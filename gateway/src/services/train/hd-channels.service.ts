import { sql } from 'kysely';
import { config } from '../../config.js';
import { getDb, json } from '../../lib/db.js';
import { createTtlCache } from '../../lib/cache.js';
import type { JsonArray, JsonObject, PinnedTtsEngine } from '../../types/db.js';
import type { TenantContext } from '../../types/index.js';

// Phase E — HD-audio channel admission control.
//
// The HD engine (Cartesia) caps concurrent TTS streams per account (15 on the Scale tier). Without
// admission control the call that crosses the cap simply fails; with it, that call is served by the
// Standard engine (OpenAI) instead — cheaper per minute, so the cap is a quality boundary, not a spend
// one. The decision is made **once, at call start**, pinned on the `call_sessions` row, and resolved
// server-side for every utterance of that call: a rep never hears the voice change mid-call.
//
// `call_sessions` doubles as the channel registry (no Redis, no new infra): a channel is an `active` row
// with `tts_engine='cartesia'` whose `last_seen_at` is inside the TTL.
//
// The TTL is now the backstop rather than the mechanism. A tab going away sends a beacon to
// /ai/call-session/release, which flips the row to 'abandoned' and frees the channel in that moment
// instead of up to 90 s later; the freshness filter below still covers the beacon that never left.
// That inversion was only possible once resume-from-draft was removed — it required stale `active`
// rows to survive indefinitely, which is why `status` used to be immutable here.

// Advisory-lock namespace, so the per-tenant lock can never collide with another feature's advisory lock.
// (Arbitrary but fixed: changing it would let an old and a new gateway admit concurrently during a deploy.)
const HD_LOCK_NAMESPACE = 0x48_44_00_01;

export interface ReserveResult {
  callSessionId: string;
  ttsEngine: PinnedTtsEngine;
  audioTier: 'hd' | 'standard';
  hdChannelsInUse: number;
}

export interface ReserveParams {
  tenantId: string;
  userId: string;
  cap: number;
  callType: string;
  language: string;
  difficulty: number;
  persona: JsonObject;
  campaignId?: string | null;
  // The Realtime lane speaks through OpenAI's speech-to-speech model and never calls /ai/tts, so it must
  // not burn an HD channel. Passing false pins Standard without touching the registry.
  wantsHd: boolean;
}

/** The tenant's HD channel cap: an explicit `settings.hdAudio.concurrency`, else the platform default. */
export function hdConcurrency(tenant: Pick<TenantContext, 'settings'>): number {
  const configured = tenant.settings?.hdAudio?.concurrency;
  if (typeof configured === 'number' && Number.isInteger(configured) && configured >= 0) {
    return configured;
  }
  return config.AI_HD_AUDIO_DEFAULT_CONCURRENCY;
}

/**
 * The admission decision itself, kept pure so the policy is testable without a database.
 * HD requires all three: the deployment runs the HD engine, the call wants HD, and a channel is free.
 */
export function decideEngine(params: {
  hdInUse: number;
  cap: number;
  hdEngineActive: boolean;
  wantsHd: boolean;
}): PinnedTtsEngine {
  const { hdInUse, cap, hdEngineActive, wantsHd } = params;
  if (!hdEngineActive || !wantsHd) return 'openai';
  return hdInUse < cap ? 'cartesia' : 'openai';
}

/**
 * Reserve a channel and pin the engine on the caller's active call session.
 *
 * The count and the write share one transaction under a per-tenant advisory lock: counting outside a lock
 * would let N simultaneous starts all observe `hdInUse = cap - 1` and every one of them admit, over-running
 * the provider cap. The lock is per tenant, so tenants never serialise against each other.
 */
export async function reserveChannel(params: ReserveParams): Promise<ReserveResult> {
  const { tenantId, userId, cap, wantsHd } = params;
  const hdEngineActive = config.AI_TTS_PROVIDER === 'cartesia';
  const ttlMs = config.AI_HD_CHANNEL_TTL_MS;

  return getDb().transaction().execute(async (trx) => {
    await sql`select pg_advisory_xact_lock(${HD_LOCK_NAMESPACE}, hashtext(${tenantId}))`.execute(trx);

    // Only count channels that could still be producing audio. `user_id != userId` excludes this rep's own
    // previous session: the partial unique index allows one active row per user, so the row we are about to
    // write replaces it — counting it would make a rep who restarts a call compete with themselves.
    let hdInUse = 0;
    if (hdEngineActive && wantsHd) {
      const staleBefore = new Date(Date.now() - ttlMs);
      const row = await trx
        .selectFrom('call_sessions')
        .select((eb) => eb.fn.countAll().as('count'))
        .where('tenant_id', '=', tenantId)
        .where('status', '=', 'active')
        .where('tts_engine', '=', 'cartesia')
        .where('last_seen_at', '>', staleBefore)
        .where('user_id', '!=', userId)
        .executeTakeFirstOrThrow();
      hdInUse = Number(row.count);
    }

    const ttsEngine = decideEngine({ hdInUse, cap, hdEngineActive, wantsHd });

    const now = new Date();
    const row = {
      tenant_id: tenantId,
      user_id: userId,
      campaign_id: params.campaignId ?? null,
      call_type: params.callType,
      language: params.language,
      difficulty: params.difficulty,
      persona: json<JsonObject>(params.persona),
      transcript: json<JsonArray>([]),
      warmth_score: 5,
      turn_index: 0,
      status: 'active',
      tts_engine: ttsEngine,
      last_seen_at: now,
      updated_at: now,
    };

    // One active row per user (idx_call_sessions_one_active). Starting a call replaces whatever draft the
    // rep abandoned earlier — the same "single active draft" rule PUT /ai/call-session already follows,
    // here inside the lock so the read and the write cannot interleave.
    //
    // Deliberately keyed by user_id alone, with no tenant predicate: it must match the unique index
    // exactly. Narrowing it by tenant would miss the active row of a user who was moved between tenants
    // and turn their next call start into a unique-violation 500. The row is the caller's own, and the
    // write below re-stamps tenant_id, so this is not a cross-tenant read.
    const existing = await trx
      .selectFrom('call_sessions')
      .select('id')
      .where('user_id', '=', userId)
      .where('status', '=', 'active')
      .executeTakeFirst();

    let callSessionId: string;
    if (existing) {
      await trx.updateTable('call_sessions').set({ ...row, started_at: now }).where('id', '=', existing.id).execute();
      callSessionId = existing.id;
    } else {
      const inserted = await trx
        .insertInto('call_sessions')
        .values(row)
        .returning('id')
        .executeTakeFirstOrThrow();
      callSessionId = inserted.id;
    }

    return {
      callSessionId,
      ttsEngine,
      audioTier: ttsEngine === 'cartesia' ? ('hd' as const) : ('standard' as const),
      hdChannelsInUse: hdInUse,
    };
  });
}

/** Refresh the channel's liveness. Scoped by tenant + user so one rep can never keep another's alive. */
export async function touchChannel(
  tenantId: string,
  userId: string,
  callSessionId: string,
): Promise<boolean> {
  const result = await getDb()
    .updateTable('call_sessions')
    .set({ last_seen_at: new Date() })
    .where('id', '=', callSessionId)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .where('status', '=', 'active')
    .executeTakeFirst();

  return Number(result.numUpdatedRows ?? 0) > 0;
}

// The pinned engine is immutable for the row's life, so it is safe to memoise. Without this, every
// sentence of every call would pay a database round trip on the time-to-first-audio path.
//
// The key carries tenant and user, not just the session id: keying by id alone would let a warm entry
// answer a request whose tenant/user predicate the database would have rejected — a cache that quietly
// undoes the isolation the query enforces.
const sessionEngineCache = createTtlCache<string, PinnedTtsEngine>(60_000);

function engineCacheKey(tenantId: string, userId: string, callSessionId: string): string {
  return `${tenantId}:${userId}:${callSessionId}`;
}

/**
 * The engine pinned on a call, or undefined when there is no usable session (no id, unknown id, another
 * tenant's id, a completed call, or a row written before Phase E). Callers fall back to the globally
 * configured provider, which is exactly the pre-Phase-E behaviour.
 *
 * This is the only source of the engine for a request: the client sends a session id, never an engine.
 */
export async function resolveSessionEngine(
  tenantId: string,
  userId: string,
  callSessionId: string | undefined,
): Promise<PinnedTtsEngine | undefined> {
  if (!callSessionId) return undefined;

  const cacheKey = engineCacheKey(tenantId, userId, callSessionId);
  const cached = sessionEngineCache.get(cacheKey);
  if (cached) return cached;

  const row = await getDb()
    .selectFrom('call_sessions')
    .select('tts_engine')
    .where('id', '=', callSessionId)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .where('status', '=', 'active')
    .executeTakeFirst()
    .catch(() => undefined);

  const engine = row?.tts_engine ?? undefined;
  if (engine) sessionEngineCache.set(cacheKey, engine);
  return engine;
}

/** Drop a memoised engine so the next lookup re-reads the row. Used by tests and manual verification. */
export function forgetSessionEngine(tenantId: string, userId: string, callSessionId: string): void {
  sessionEngineCache.delete(engineCacheKey(tenantId, userId, callSessionId));
}
