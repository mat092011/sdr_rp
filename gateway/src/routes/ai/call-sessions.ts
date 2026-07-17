import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { supabaseAdmin } from '../../lib/supabase.js';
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
  warmth_score: number;
  turn_index: number;
  started_at: string;
  updated_at: string;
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
    startedAt: r.started_at,
    updatedAt: r.updated_at,
  };
}

export async function callSessionRoutes(fastify: FastifyInstance) {
  // PUT /ai/call-session — upsert the user's single active draft (one row per user).
  // Called after every phrase (rep + prospect) so an interrupted call can be resumed.
  fastify.put('/ai/call-session', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = saveSchema.parse(request.body);
    const { tenant, user } = request;

    const { data: existing } = await supabaseAdmin
      .from('call_sessions')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();

    const row = {
      tenant_id: tenant.id,
      user_id: user.id,
      campaign_id: body.campaignId ?? null,
      call_type: body.callType,
      language: body.language,
      difficulty: body.difficulty,
      persona: body.persona,
      transcript: body.transcript,
      warmth_score: body.warmthScore,
      turn_index: body.turnIndex,
      status: 'active',
      updated_at: new Date().toISOString(),
    };

    if (existing) {
      const { error } = await supabaseAdmin.from('call_sessions').update(row).eq('id', existing.id);
      if (error) throw createAppError('DB_ERROR', error.message, 500);
      return reply.send({ id: existing.id });
    }

    const { data, error } = await supabaseAdmin
      .from('call_sessions')
      .insert(row)
      .select('id')
      .single();
    if (error) throw createAppError('DB_ERROR', error.message, 500);
    return reply.send({ id: data.id });
  });

  // GET /ai/call-session/active — the user's current unfinished draft, or null.
  fastify.get('/ai/call-session/active', async (request, reply) => {
    const { id: userId } = request.user;

    const { data, error } = await supabaseAdmin
      .from('call_sessions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw createAppError('DB_ERROR', error.message, 500);
    return reply.send({ session: data ? toCallSession(data as DbCallSession) : null });
  });

  // POST /ai/call-session/complete — finalize the active draft (End Call / coach saved).
  // Idempotent: no-op if there is no active draft.
  fastify.post('/ai/call-session/complete', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = completeSchema.parse(request.body ?? {});
    const { id: userId } = request.user;
    const { tenant } = request;

    const { error } = await supabaseAdmin
      .from('call_sessions')
      .update({ status: 'completed', updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('status', 'active');

    if (error) throw createAppError('DB_ERROR', error.message, 500);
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
