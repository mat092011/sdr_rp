import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getDb, json } from '../../lib/db.js';
import type { JsonArray, JsonObject } from '../../types/db.js';
import { createAppError } from '../../types/index.js';
import { track } from '../../services/usage.service.js';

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
  usage: z.object({
    tokensIn: z.number().finite().optional(),
    tokensOut: z.number().finite().optional(),
    model: z.string().max(200).optional(),
    durationMs: z.number().finite().min(0).optional(),
    mode: z.enum(['realtime', 'http']).optional(),
    fallbackReason: z.string().max(300).optional(),
    hintCount: z.number().int().min(0).optional(),
    bargeInCount: z.number().int().min(0).optional(),
  }).optional(),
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

export async function callSessionRoutes(fastify: FastifyInstance) {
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

  // GET /ai/call-session/active — the user's current unfinished draft, or null.
  fastify.get('/ai/call-session/active', async (request, reply) => {
    const { id: userId } = request.user;

    let row;
    try {
      row = await getDb()
        .selectFrom('call_sessions')
        .selectAll()
        .where('user_id', '=', userId)
        .where('status', '=', 'active')
        .orderBy('updated_at', 'desc')
        .limit(1)
        .executeTakeFirst();
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    return reply.send({ session: row ? toCallSession(row as unknown as DbCallSession) : null });
  });

  // POST /ai/call-session/complete — finalize the active draft (End Call / coach saved).
  // Idempotent: no-op if there is no active draft.
  fastify.post('/ai/call-session/complete', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = completeSchema.parse(request.body ?? {});
    const { id: userId } = request.user;
    const { tenant } = request;

    try {
      await getDb()
        .updateTable('call_sessions')
        .set({ status: 'completed', updated_at: new Date() })
        .where('user_id', '=', userId)
        .where('status', '=', 'active')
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
        },
      });
    }
    return reply.send({ success: true });
  });
}
