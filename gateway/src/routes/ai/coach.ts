import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { supabaseAdmin } from '../../lib/supabase.js';
import { getTrainPrompts } from '../../services/train-prompts.service.js';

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
});

export async function coachRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/coach', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const transcriptText = body.transcript
      .map((t) => `${t.role === 'rep' ? 'REP' : 'PROSPECT'}: ${t.content}`)
      .join('\n');

    const prompts = await getTrainPrompts(tenant.id);
    const systemPrompt = prompts.coach_system;

    const userPrompt = `
Analyze this ${body.callType.replace('_', ' ')} call:

TRANSCRIPT:
${transcriptText}

Call stats:
- Duration: ${Math.round(body.durationSeconds / 60)} minutes
- Final warmth score: ${body.finalWarmth}/10
- Turn count: ${body.transcript.length}

Return a JSON object with this exact structure:
{
  "grade": "A|B|C|D|F",
  "overallScore": <0-100>,
  "summary": "2-3 sentence overall assessment",
  "pillars": {
    "opening": { "score": <0-10>, "feedback": "specific feedback" },
    "discovery": { "score": <0-10>, "feedback": "specific feedback" },
    "valueProposition": { "score": <0-10>, "feedback": "specific feedback" },
    "objectionHandling": { "score": <0-10>, "feedback": "specific feedback" },
    "closing": { "score": <0-10>, "feedback": "specific feedback" }
  },
  "talkRatio": <rep percentage 0-100>,
  "bestMoment": { "quote": "exact REP line from transcript", "why": "why it worked" },
  "worstMoment": { "quote": "exact REP line from transcript", "why": "what went wrong" },
  "topImprovements": ["improvement 1", "improvement 2", "improvement 3"],
  "nextDrill": { "name": "drill name", "description": "what to practice and how" }
}

Return only valid JSON, no markdown.
`;

    const aiResponse = await chatComplete(tenant.id, tenant.aiProvider, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ], { temperature: 0.3, maxTokens: 1500 });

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
        },
      }),
      supabaseAdmin.from('call_reports').insert({
        tenant_id: tenant.id,
        user_id: user.id,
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
