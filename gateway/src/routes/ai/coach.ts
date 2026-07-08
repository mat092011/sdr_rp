import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { supabaseAdmin } from '../../lib/supabase.js';
import { getTrainPrompts, interpolate } from '../../services/train-prompts.service.js';
import { getAiPrompts, parsePillarLines } from '../../services/ai-prompts.service.js';
import { config } from '../../config.js';

const turnSchema = z.object({
  role: z.enum(['rep', 'prospect']),
  content: z.string(),
  timestamp: z.number().optional(),
});

const schema = z.object({
  callType: z.string(),
  language: z.string().default('en'),
  transcript: z.array(turnSchema),
  finalWarmth: z.number().min(0).max(10),
  durationSeconds: z.number().int().min(0),
  campaignId: z.string().uuid().optional(),
  // D2 telemetry: barge-in activations during the call (for RMS-threshold tuning).
  bargeInCount: z.number().int().min(0).optional(),
});

export async function coachRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/coach', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceDemoLimit('calls', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const transcriptText = body.transcript
      .map((t) => `${t.role === 'rep' ? 'REP' : 'PROSPECT'}: ${t.content}`)
      .join('\n');

    const [trainPrompts, aiPrompts] = await Promise.all([
      getTrainPrompts(tenant.id),
      getAiPrompts(),
    ]);
    const systemPrompt = trainPrompts.coach_system;

    const pillarsText =
      aiPrompts[`coach_pillars_${body.callType}`] ?? aiPrompts.coach_pillars_cold_call ?? '';
    const pillars = parsePillarLines(pillarsText);
    const pillarsSchema = pillars
      .map((p) => `    "${p.key}": { "score": <0-10>, "feedback": "feedback on: ${p.description}" }`)
      .join(',\n');

    const userPrompt = interpolate(aiPrompts.coach_user_template ?? '', {
      callType: body.callType.replace('_', ' '),
      transcript: transcriptText,
      durationMinutes: String(Math.round(body.durationSeconds / 60)),
      finalWarmth: String(body.finalWarmth),
      turnCount: String(body.transcript.length),
      pillarsSchema,
    });

    const t0 = Date.now();
    const aiResponse = await chatComplete(tenant.id, tenant.aiProvider, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ], {
      temperature: 0.3,
      maxTokens: 1500,
      // Env override is an OpenAI model id; other providers keep their per-provider default.
      model: tenant.aiProvider === 'openai' ? config.COACH_MODEL : undefined,
    });
    const aiMs = Date.now() - t0;

    let parsed: unknown;
    try {
      parsed = JSON.parse(aiResponse.content);
    } catch {
      parsed = { raw: aiResponse.content };
    }

    const grade = (parsed as { grade?: string })?.grade;

    await Promise.all([
      track({
        tenantId: tenant.id,
        userId: user.id,
        eventType: 'call_completed',
        feature: 'train',
        tokensIn: aiResponse.tokensIn,
        tokensOut: aiResponse.tokensOut,
        aiProvider: tenant.aiProvider,
        aiModel: aiResponse.model,
        metadata: {
          callType: body.callType,
          turnCount: body.transcript.length,
          finalWarmth: body.finalWarmth,
          grade,
          aiMs,
          bargeInCount: body.bargeInCount,
        },
      }),
      supabaseAdmin.from('call_reports').insert({
        tenant_id: tenant.id,
        user_id: user.id,
        campaign_id: body.campaignId ?? null,
        call_type: body.callType,
        language: body.language,
        transcript: body.transcript,
        warmth_final: body.finalWarmth,
        grade: grade ?? null,
        report: parsed,
      }),
    ]);

    return reply.send({ report: parsed, model: aiResponse.model });
  });
}
