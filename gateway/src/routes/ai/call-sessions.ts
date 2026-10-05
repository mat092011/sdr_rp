import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../config.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getDb, json } from '../../lib/db.js';
import { logger } from '../../lib/logger.js';
import type { JsonArray, JsonObject } from '../../types/db.js';
import { createAppError } from '../../types/index.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoUserQuota } from '../../plugins/demo.plugin.js';
import { hdConcurrency, reserveChannel, touchChannel } from '../../services/train/hd-channels.service.js';
import { callArmsMetadata, resolveExperimentArms } from '../../services/train/experiment-arms.service.js';
import { resolveIdleLine } from '../../services/train/idle-lines.js';
import { hasCoachableRepTurns } from './coach-report.js';

const turnSchema = z.object({
  role: z.enum(['rep', 'prospect']),
  content: z.string(),
  timestamp: z.number().optional(),
});

const personaSchema = z.object({
  name: z.string(),
  title: z.string(),
  company: z.string(),
  personality: z.string().optional(),
  // Persisted since Phase E: the voice is resolved server-side from { gender, language }, so a resumed
  // draft that dropped `gender` here came back speaking with the wrong voice.
  gender: z.enum(['female', 'male']).optional(),
});

const saveSchema = z.object({
  callType: z.string(),
  persona: personaSchema,
  language: z.string().default('en'),
  difficulty: z.number().int().min(1).max(3),
  transcript: z.array(turnSchema),
  warmthScore: z.number().min(0).max(10),
  turnIndex: z.number().int().min(0),
  campaignId: z.string().uuid().optional(),
});

const completeSchema = z.object({
  // E15 — which call this completion closes, so its row carries that call's A/B arms. Optional: a
  // client that predates E15 still completes, its row just goes unstamped.
  callSessionId: z.string().uuid().optional(),
  usage: z.object({
    tokensIn: z.number().finite().optional(),
    tokensOut: z.number().finite().optional(),
    model: z.string().max(200).optional(),
    durationMs: z.number().finite().min(0).optional(),
    // `realtime` and `fallbackReason` are kept for a tab that was already mid-Realtime-call when the
    // 2026-09-22 deploy landed: its media path is browser<->OpenAI, so the call runs to completion and
    // then posts this. Narrowing the enum would turn that graceful tail into a 400 on the last request
    // of somebody's call. Nothing writes either field any more.
    mode: z.enum(['realtime', 'http']).optional(),
    fallbackReason: z.string().max(300).optional(),
    // Live coach hints delivered during the call (routes/ai/coach-hint.ts).
    hintCount: z.number().int().min(0).optional(),
    bargeInCount: z.number().int().min(0).optional(),
    // The idle lifecycle hung the call up instead of the rep pressing End Call (Phase E).
    abandoned: z.boolean().optional(),
  }).optional(),
});

// Phase E — a call start reserves an HD channel before any audio is produced.
const startSchema = z.object({
  callType: z.string(),
  persona: personaSchema,
  language: z.string().default('en'),
  difficulty: z.number().int().min(1).max(3),
  campaignId: z.string().uuid().optional(),
});

const heartbeatSchema = z.object({
  callSessionId: z.string().uuid(),
});

interface DbCallSession {
  id: string;
  campaign_id: string | null;
  call_type: string;
  language: string;
  difficulty: number;
  persona: unknown;
  transcript: unknown;
  // pg returns numeric as string and timestamptz as Date; both normalised below.
  warmth_score: number | string;
  turn_index: number;
  started_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

// Map a draft row to the camelCase shape the client feeds into resumeSession().
function toCallSession(r: DbCallSession) {
  return {
    id: r.id,
    campaignId: r.campaign_id,
    callType: r.call_type,
    language: r.language,
    difficulty: r.difficulty,
    persona: r.persona,
    transcript: r.transcript,
    warmthScore: Number(r.warmth_score),
    turnIndex: r.turn_index,
    startedAt: toIso(r.started_at),
    updatedAt: toIso(r.updated_at),
  };
}

/**
 * End the caller's live call without a decision: the channel is freed now rather than at the TTL,
 * and the transcript survives so a coach report can still be built from it.
 *
 * Older abandoned rows for the same user go with it. One unfinished call per rep mirrors the
 * one-active-row rule the partial unique index already enforces, and the banner can only offer the
 * most recent one anyway — the rest would be undeletable through the UI.
 */
async function abandonSession(userId: string, where: 'any' | 'stale'): Promise<void> {
  const db = getDb();

  let query = db
    .updateTable('call_sessions')
    .set({ status: 'abandoned', updated_at: new Date() })
    .where('user_id', '=', userId)
    .where('status', '=', 'active');

  if (where === 'stale') {
    query = query.where('last_seen_at', '<', new Date(Date.now() - config.AI_HD_CHANNEL_TTL_MS));
  }

  const result = await query.returning('id').execute();
  const kept = result.map((row) => row.id);
  if (kept.length === 0) return;

  await db
    .deleteFrom('call_sessions')
    .where('user_id', '=', userId)
    .where('status', '=', 'abandoned')
    .where('id', 'not in', kept)
    .execute();
}

/**
 * The unload beacon, alone in its own encapsulation context.
 *
 * `navigator.sendBeacon` cannot send JSON here: the gateway is a different origin from the app, so
 * `application/json` would make the request non-simple and require a CORS preflight, which a page
 * being torn down cannot complete. `text/plain` is CORS-safelisted and goes out with no preflight.
 *
 * That is also why this is a nested plugin rather than a parser on `callSessionRoutes`, and the
 * reason is narrower than it first looks. Fastify already accepts `text/plain` on every route by
 * default, so the preflight was never a barrier here — but its default parser hands the handler a
 * raw *string*, which every zod schema in this file rejects with a 400 before anything is written.
 * The parser below is what changes that: it `JSON.parse`s the body into an object the schema will
 * accept. Registered on the parent it would therefore have promoted `/start`, `/heartbeat`,
 * `/complete` and `PUT /ai/call-session` from "harmless 400" to genuinely writable without a
 * preflight — and that last one writes the caller's transcript from the request body.
 *
 * Today the attack does not land: the Better Auth session cookie is `SameSite=Lax` (verified in the
 * installed version — `crossSubDomainCookies` sets `domain` and leaves `sameSite` alone), so a
 * cross-site POST arrives with no cookie and is rejected as unauthenticated. The origin check below
 * is the barrier that does not depend on that, because a future `defaultCookieAttributes` of
 * `sameSite: 'none'` — which is what hosting the app on a separate registrable domain would need —
 * would otherwise turn this into live CSRF silently.
 */
async function releaseBeaconRoute(fastify: FastifyInstance) {
  fastify.addContentTypeParser('text/plain', { parseAs: 'string' }, (_request, body, done) => {
    if (!body) return done(null, {});
    try {
      done(null, JSON.parse(body as string));
    } catch {
      // A malformed beacon is not worth a 400 nobody will ever see; the zod schema below rejects it.
      done(null, {});
    }
  });

  // POST /ai/call-session/release — sent by navigator.sendBeacon when the tab goes away mid-call.
  // Frees the HD channel immediately instead of waiting out AI_HD_CHANNEL_TTL_MS, and emits the
  // completion event that a closed tab has never produced (E10: 1146 call turns, 4 completions).
  fastify.post('/ai/call-session/release', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    // The browser attaches `Origin` to every cross-origin POST, beacons included, and it cannot be
    // forged by page script. Anything not from the app is refused before it can end a live call.
    const origin = request.headers.origin;
    if (origin && origin !== config.CORS_ORIGIN) {
      throw createAppError('FORBIDDEN', 'Cross-origin release is not allowed', 403);
    }

    const body = completeSchema.parse(request.body ?? {});
    const { id: userId } = request.user;
    const { tenant } = request;

    try {
      await abandonSession(userId, 'any');
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    await track({
      tenantId: tenant.id,
      userId,
      eventType: 'call_turn',
      feature: 'train',
      tokensIn: Math.min(2_000_000, Math.max(0, body.usage?.tokensIn ?? 0)),
      tokensOut: Math.min(2_000_000, Math.max(0, body.usage?.tokensOut ?? 0)),
      aiProvider: 'openai',
      aiModel: body.usage?.model,
      metadata: {
        durationMs: body.usage?.durationMs,
        mode: body.usage?.mode,
        bargeInCount: body.usage?.bargeInCount,
        // Always true here: reaching this route means the tab went away mid-call.
        abandoned: true,
        ...(await callArmsMetadata(tenant.id, userId, body.callSessionId)),
      },
    });

    return reply.send({ success: true });
  });
}

export async function callSessionRoutes(fastify: FastifyInstance) {
  await fastify.register(releaseBeaconRoute);
  // POST /ai/call-session/start — reserve an HD-audio channel and pin the TTS engine for the whole call
  // (Phase E). Must run BEFORE the opener, whose audio already consumes the channel. The engine returned
  // here is informational for the client (an "HD/Standard" badge); every /ai/tts request re-resolves it
  // server-side from the session id, so the client can never talk itself onto the HD engine.
  fastify.post('/ai/call-session/start', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    // The self-serve demo's call cap sits here rather than on the coach route, because
    // this is where `call_started` is written. Counting completions instead would let a
    // demo user who closes the tab at the end of every call take unlimited calls.
    await enforceDemoUserQuota('calls', request, reply);
    if (reply.sent) return;

    const body = startSchema.parse(request.body);
    const { tenant, user } = request;

    // E15 — decided here, from tenant settings alone, and pinned on the row with the engine. Nothing in
    // the request body can influence it; the schema has no field for it and zod strips unknown keys.
    const arms = resolveExperimentArms(tenant.settings);

    let reservation;
    try {
      reservation = await reserveChannel({
        tenantId: tenant.id,
        userId: user.id,
        cap: hdConcurrency(tenant),
        callType: body.callType,
        language: body.language,
        difficulty: body.difficulty,
        persona: body.persona as JsonObject,
        campaignId: body.campaignId ?? null,
        experimentArms: arms,
      });
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    const idleContext = {
      language: body.language,
      personality: body.persona.personality,
      difficulty: body.difficulty,
      persona: body.persona,
    };

    // Not gated by enforceDemoLimit: the per-*tenant* demo quota counts `call_completed` (emitted by the
    // coach route), and adding a second gate here would silently change demo behaviour. The self-serve
    // per-user cap does gate here, at the top of the handler — see enforceDemoUserQuota above.
    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'call_started',
      feature: 'train',
      metadata: {
        callType: body.callType,
        language: body.language,
        difficulty: body.difficulty,
        personality: body.persona.personality,
        gender: body.persona.gender,
        // A literal since the Realtime lane was removed (2026-09-22): Train has one transport, and
        // measurement queries that filter on `mode` keep matching without a rewrite.
        mode: 'http',
        ttsEngine: reservation.ttsEngine,
        audioTier: reservation.audioTier,
        hdChannelsInUse: reservation.hdChannelsInUse,
        // The one row every call writes, so the count of calls per arm is read from here.
        callSessionId: reservation.callSessionId,
        arms,
      },
    });

    return reply.send({
      callSessionId: reservation.callSessionId,
      ttsEngine: reservation.ttsEngine,
      audioTier: reservation.audioTier,
      // The client needs its arm for the parts it plays itself — the filler bank is fetched and
      // seeded in the browser. It is informational there, never sent back as a choice.
      arms,
      // Idle lifecycle: thresholds and the two utterances travel with the reservation so the client needs
      // no extra round trip at the moment the call has gone quiet.
      idle: {
        nudgeMs: config.AI_IDLE_NUDGE_MS,
        hangupMs: config.AI_IDLE_HANGUP_MS,
        maxOpenMicMs: config.AI_IDLE_MAX_OPEN_MIC_MS,
        nudgeText: resolveIdleLine('nudge', idleContext),
        signOffText: resolveIdleLine('signOff', idleContext),
      },
    });
  });

  // POST /ai/call-session/heartbeat — keep the reserved channel alive (~30 s from the client). A channel
  // unseen for AI_HD_CHANNEL_TTL_MS is counted free again, so a crashed tab releases itself.
  fastify.post('/ai/call-session/heartbeat', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = heartbeatSchema.parse(request.body);
    const { tenant, user } = request;

    let alive: boolean;
    try {
      alive = await touchChannel(tenant.id, user.id, body.callSessionId);
    } catch (error) {
      // A failed heartbeat is not worth failing the call over — the worst case is the channel being
      // reclaimed early, which the next start re-decides cleanly.
      logger.warn({ tenantId: tenant.id, message: (error as Error)?.message }, 'call-session heartbeat failed');
      return reply.send({ alive: false });
    }

    return reply.send({ alive });
  });

  // PUT /ai/call-session — upsert the user's single active draft (one row per user).
  // Called after every phrase (rep + prospect) so an interrupted call can be resumed.
  fastify.put('/ai/call-session', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = saveSchema.parse(request.body);
    const { tenant, user } = request;

    const db = getDb();

    const existing = await db
      .selectFrom('call_sessions')
      .select('id')
      .where('user_id', '=', user.id)
      .where('status', '=', 'active')
      .executeTakeFirst()
      .catch(() => undefined);

    const row = {
      tenant_id: tenant.id,
      user_id: user.id,
      campaign_id: body.campaignId ?? null,
      call_type: body.callType,
      language: body.language,
      difficulty: body.difficulty,
      persona: json<JsonObject>(body.persona),
      transcript: json<JsonArray>(body.transcript),
      warmth_score: body.warmthScore,
      turn_index: body.turnIndex,
      status: 'active',
      updated_at: new Date(),
    };

    try {
      if (existing) {
        await db.updateTable('call_sessions').set(row).where('id', '=', existing.id).execute();
        return reply.send({ id: existing.id });
      }

      const inserted = await db
        .insertInto('call_sessions')
        .values(row)
        .returning('id')
        .executeTakeFirstOrThrow();
      return reply.send({ id: inserted.id });
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
  });

  // GET /ai/call-session/abandoned — the call the rep never finished, so Train can offer to build a
  // coach report from it or throw it away.
  fastify.get('/ai/call-session/abandoned', async (request, reply) => {
    const { id: userId } = request.user;

    let row;
    try {
      // Backstop for the beacon that never left — a browser crash, a dead battery, no connectivity.
      // Opening Train is the moment the answer is needed, so the staleness check runs here rather
      // than waiting for the hourly sweep.
      await abandonSession(userId, 'stale');

      row = await getDb()
        .selectFrom('call_sessions')
        .selectAll()
        .where('user_id', '=', userId)
        .where('status', '=', 'abandoned')
        .orderBy('updated_at', 'desc')
        .limit(1)
        .executeTakeFirst();
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    // A call the rep never spoke in has nothing to coach. /ai/coach rejects it with a 422, so
    // surfacing it would offer a button that cannot work; it ages out on the sweep instead.
    const transcript = (row?.transcript ?? []) as { role: string; content: string }[];
    const offerable = row && Array.isArray(transcript) && hasCoachableRepTurns(transcript);

    return reply.send({ session: offerable ? toCallSession(row as unknown as DbCallSession) : null });
  });

  // POST /ai/call-session/complete — finalize the caller's draft (End Call, coach report saved, or
  // the rep discarding an abandoned call). Idempotent: no-op if there is no draft.
  fastify.post('/ai/call-session/complete', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = completeSchema.parse(request.body ?? {});
    const { id: userId } = request.user;
    const { tenant } = request;

    try {
      await getDb()
        .updateTable('call_sessions')
        .set({ status: 'completed', updated_at: new Date() })
        .where('user_id', '=', userId)
        // 'abandoned' too: deciding what to do with an interrupted call is what closes it, and by
        // then the row is no longer active. Without this the banner's Delete would silently no-op.
        .where('status', 'in', ['active', 'abandoned'])
        .execute();
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    if (body.usage) {
      await track({
        tenantId: tenant.id,
        userId,
        eventType: 'call_turn',
        feature: 'train',
        tokensIn: Math.min(2_000_000, Math.max(0, body.usage.tokensIn ?? 0)),
        tokensOut: Math.min(2_000_000, Math.max(0, body.usage.tokensOut ?? 0)),
        aiProvider: 'openai',
        aiModel: body.usage.model,
        metadata: {
          durationMs: body.usage.durationMs,
          mode: body.usage.mode,
          fallbackReason: body.usage.fallbackReason,
          hintCount: body.usage.hintCount,
          bargeInCount: body.usage.bargeInCount,
          ...(body.usage.abandoned ? { abandoned: true } : {}),
          ...(await callArmsMetadata(tenant.id, userId, body.callSessionId)),
        },
      });
    }
    return reply.send({ success: true });
  });
}
