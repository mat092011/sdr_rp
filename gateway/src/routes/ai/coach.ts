import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getDb, json } from '../../lib/db.js';
import { getTrainPrompts, interpolate } from '../../services/train-prompts.service.js';
import { getAiPrompts, parsePillarLines } from '../../services/ai-prompts.service.js';
import { config } from '../../config.js';
import { createAppError } from '../../types/index.js';
import { parseCoachReport, hasCoachableRepTurns } from './coach-report.js';

const turnSchema = z.object({
  role: z.enum(['rep', 'prospect']),
  content: z.string(),
  timestamp: z.number().optional(),
});

// Same shape the chat/realtime routes accept, so the frontend can reuse its campaign context.
const campaignContextSchema = z.object({
  productName: z.string().nullable().optional(),
  productDescription: z.string().nullable().optional(),
  painPoints: z.array(z.string()).optional(),
  icp: z.object({
    industries: z.array(z.string()).optional(),
    companySizes: z.array(z.string()).optional(),
    titles: z.array(z.string()).optional(),
    geographies: z.array(z.string()).optional(),
  }).optional(),
  userNotes: z.string().nullable().optional(),
}).optional();

const schema = z.object({
  callType: z.string(),
  language: z.string().default('en'),
  transcript: z.array(turnSchema),
  finalWarmth: z.number().min(0).max(10),
  durationSeconds: z.number().int().min(0),
  campaignId: z.string().uuid().optional(),
  // Optional (older clients omit them): the coach_system rubric interpolates these.
  persona: z.object({
    name: z.string().optional(),
    title: z.string().optional(),
    company: z.string().optional(),
  }).optional(),
  difficulty: z.number().int().min(1).max(3).optional(),
  campaignContext: campaignContextSchema,
});

// Fallback used only if the DB coach_system row is missing/blank, so a deleted prompt can't 502 all
// coaching. Mirrors the seed in migration 0011.
const DEFAULT_COACH_SYSTEM =
  'You are an expert B2B sales coach analyzing a sales call recording. Be specific, honest, and actionable. Return structured JSON only.';

// Train difficulty (1-3) -> the warm/realistic/brutal label the coach_system rubric expects.
const DIFFICULTY_LABELS: Record<number, string> = { 1: 'warm', 2: 'realistic', 3: 'brutal' };

/**
 * Build the {{context}} block the coach_system rubric parses (its "STEP 0 - PARSE CONTEXT").
 * Never returns an empty string: an unfilled {{context}} makes the model treat the input as
 * incomplete and refuse. When there is no campaign context, we say so explicitly instead.
 */
export function buildCoachContext(cc: z.infer<typeof campaignContextSchema>): string {
  const lines: string[] = [];
  if (cc?.productName) lines.push(`PRODUCT: ${cc.productName}${cc.productDescription ? ` — ${cc.productDescription}` : ''}`);
  if (cc?.painPoints?.length) lines.push(`PAIN_POINTS: ${cc.painPoints.join('; ')}`);
  const icpParts = [cc?.icp?.industries?.join(', '), cc?.icp?.companySizes?.join(', '), cc?.icp?.titles?.join(', ')].filter(Boolean);
  if (icpParts.length) lines.push(`ICP: ${icpParts.join(' | ')}`);
  if (cc?.userNotes) lines.push(`NOTES: ${cc.userNotes}`);
  if (!lines.length) {
    return 'No external prospect-research context (signals, pain points, proof points, incumbent, prior commitments, buying committee) was provided for this practice session. Evaluate the REP on the transcript and call stats alone, and do not penalise the rep for missing context.';
  }
  return lines.join('\n');
}

interface CoachPromptInput {
  callType: string;
  finalWarmth: number;
  difficulty?: number;
  persona?: { name?: string; title?: string; company?: string };
  campaignContext?: z.infer<typeof campaignContextSchema>;
}

/**
 * Interpolate the coach_system rubric's {{placeholders}}. Sending it raw (as this route used to)
 * leaks literal {{context}}/{{callType}}/… tokens, which makes the model refuse with
 * "insufficient_input". A placeholder-free prompt passes through interpolate unchanged.
 */
export function buildCoachSystemPrompt(coachSystem: string | undefined, input: CoachPromptInput): string {
  return interpolate(coachSystem ?? DEFAULT_COACH_SYSTEM, {
    callType: input.callType,
    prospectName: input.persona?.name ?? 'the prospect',
    prospectTitle: input.persona?.title ?? '',
    prospectCompany: input.persona?.company ?? '',
    finalWarmth: String(input.finalWarmth),
    difficulty: DIFFICULTY_LABELS[input.difficulty ?? 2] ?? 'realistic',
    context: buildCoachContext(input.campaignContext),
  }, 'coach_system');
}

export async function coachRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/coach', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceDemoLimit('calls', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    // Fail fast with a typed error when the rep never spoke, instead of paying for an AI call
    // that is guaranteed to return an unrenderable report. See hasCoachableRepTurns for why.
    if (!hasCoachableRepTurns(body.transcript)) {
      throw createAppError(
        'INSUFFICIENT_TRANSCRIPT',
        'Not enough of the call to generate a report. Speak with the prospect before ending the call.',
        422,
      );
    }

    const transcriptText = body.transcript
      .map((t) => `${t.role === 'rep' ? 'REP' : 'PROSPECT'}: ${t.content}`)
      .join('\n');

    const trainPrompts = getTrainPrompts();
    const aiPrompts = getAiPrompts();
    const systemPrompt = buildCoachSystemPrompt(trainPrompts.coach_system, body);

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
    }, 'coach_user_template');

    const t0 = Date.now();
    const aiResponse = await aiApi.generateText(tenant.id, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ], {
      temperature: 0.3,
      maxTokens: 3000,
      model: config.AI_COACH_MODEL,
      expectJson: true,
    });
    const aiMs = Date.now() - t0;

    const parsed = parseCoachReport(aiResponse.content);
    if (!parsed) {
      // Distinguish "model refused the prompt" (usually coach_system expecting input the gateway
      // doesn't supply) from generic malformed output — the former points ops at the prompt config.
      const refused = /"status"\s*:\s*"insufficient_input"/.test(aiResponse.content);
      request.log.warn(
        {
          tenantId: tenant.id,
          model: aiResponse.model,
          refused,
          systemPromptLen: systemPrompt.length,
          // Full content (bounded) — the 200-char head hid the refusal reason that revealed this bug.
          content: aiResponse.content.slice(0, 4000),
        },
        refused
          ? 'coach model refused (insufficient_input) — coach_system likely expects input the gateway does not send'
          : 'coach returned an unusable report',
      );
      throw refused
        ? createAppError('COACH_PROMPT_REJECTED', 'Coaching could not run for this call. An administrator may need to review the coach prompt.', 502)
        : createAppError('AI_BAD_OUTPUT', 'The AI returned an unexpected coaching report. Please try again.', 502);
    }

    const grade = parsed.grade;

    const [, insertResult] = await Promise.all([
      track({
        tenantId: tenant.id,
        userId: user.id,
        eventType: 'call_completed',
        feature: 'train',
        tokensIn: aiResponse.tokensIn,
        tokensOut: aiResponse.tokensOut,
        costUsd: aiResponse.costUsd,
        aiProvider: aiResponse.provider,
        aiModel: aiResponse.model,
        metadata: {
          callType: body.callType,
          turnCount: body.transcript.length,
          finalWarmth: body.finalWarmth,
          grade,
          aiMs,
        },
      }),
      // Saving the report must never fail the response, so the rejection is
      // caught here rather than propagating out of Promise.all.
      getDb()
        .insertInto('call_reports')
        .values({
          tenant_id: tenant.id,
          user_id: user.id,
          campaign_id: body.campaignId ?? null,
          call_type: body.callType,
          language: body.language,
          transcript: json(body.transcript),
          warmth_final: body.finalWarmth,
          grade: grade ?? null,
          report: json(parsed),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .then((row) => ({ data: row, error: null as Error | null }))
        .catch((error: Error) => ({ data: null, error })),
    ]);
    if (insertResult.error) {
      request.log.error({ err: insertResult.error, tenantId: tenant.id }, 'failed to save call report');
    }

    return reply.send({ report: parsed, model: aiResponse.model, reportId: insertResult.data?.id ?? null });
  });
}
