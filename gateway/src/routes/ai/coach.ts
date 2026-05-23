import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { supabaseAdmin } from '../../lib/supabase.js';
import { getTrainPrompts } from '../../services/train-prompts.service.js';

const CALL_TYPE_PILLARS: Record<string, { key: string; label: string; description: string }[]> = {
  cold_call: [
    { key: 'hook', label: 'Hook', description: 'Opening line that earns attention and avoids instant hang-up' },
    { key: 'permissionToTalk', label: 'Permission to Talk', description: 'Pattern interrupt / getting past defenses' },
    { key: 'qualification', label: 'Qualification', description: 'Quickly uncovering fit and pain' },
    { key: 'valueTeaser', label: 'Value Teaser', description: 'Creating curiosity without pitching the full product' },
    { key: 'nextStepBooking', label: 'Next Step', description: 'Securing a meeting or clear next action' },
  ],
  discovery: [
    { key: 'questionQuality', label: 'Question Quality', description: 'Open-ended, insight-generating questions' },
    { key: 'activeListening', label: 'Active Listening', description: 'Following up on answers, not just moving on' },
    { key: 'painUncovering', label: 'Pain Uncovering', description: 'Going deep on business problems and impact' },
    { key: 'stakeholderMapping', label: 'Stakeholder Mapping', description: 'Understanding decision process and buyers' },
    { key: 'nextSteps', label: 'Next Steps', description: 'Clear commitments and mutual action plan' },
  ],
  demo: [
    { key: 'personalization', label: 'Personalization', description: "Demo tailored to prospect's specific pain" },
    { key: 'storytelling', label: 'Storytelling', description: 'Narrative flow and before/after framing' },
    { key: 'featureBenefit', label: 'Feature → Benefit', description: 'Linking features to business outcomes' },
    { key: 'handlingQuestions', label: 'Handling Questions', description: 'Live Q&A confidence and accuracy' },
    { key: 'callToAction', label: 'Call to Action', description: 'Driving a clear next step from the demo' },
  ],
  closing: [
    { key: 'trialClose', label: 'Trial Close', description: 'Gauging buyer readiness throughout the call' },
    { key: 'urgency', label: 'Urgency', description: 'Creating genuine, non-manipulative urgency' },
    { key: 'objectionHandling', label: 'Objection Handling', description: 'Addressing last-mile blockers' },
    { key: 'valueReaffirmation', label: 'Value Reaffirmation', description: 'ROI and value summary before close' },
    { key: 'commitment', label: 'Commitment', description: 'Securing a definitive decision or next step' },
  ],
  negotiation: [
    { key: 'anchoring', label: 'Anchoring', description: 'Setting a strong initial frame or position' },
    { key: 'concessionManagement', label: 'Concessions', description: 'Trading concessions strategically' },
    { key: 'valueVsPrice', label: 'Value vs Price', description: 'Keeping conversation on value, not just cost' },
    { key: 'walkAwayDiscipline', label: 'Walk-Away Discipline', description: 'Holding firm without damaging the relationship' },
    { key: 'dealStructure', label: 'Deal Structure', description: 'Creative deal construction and packaging' },
  ],
  objection_handling: [
    { key: 'listensFirst', label: 'Listens First', description: 'Understanding the real objection before responding' },
    { key: 'acknowledgment', label: 'Acknowledgment', description: 'Validating concern without agreeing' },
    { key: 'reframe', label: 'Reframe', description: 'Pivoting from objection to value' },
    { key: 'evidence', label: 'Evidence', description: 'Using proof points, social proof, and data' },
    { key: 'moveForward', label: 'Move Forward', description: 'Gaining commitment after handling the objection' },
  ],
};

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

    const pillars = CALL_TYPE_PILLARS[body.callType] ?? CALL_TYPE_PILLARS['cold_call']!;
    const pillarsSchema = pillars
      .map((p) => `    "${p.key}": { "score": <0-10>, "feedback": "feedback on: ${p.description}" }`)
      .join(',\n');

    const userPrompt = `
Analyze this ${body.callType.replace('_', ' ')} call. Evaluate ONLY the REP's performance — PROSPECT lines are context only, never evaluate them.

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
${pillarsSchema}
  },
  "talkRatio": <rep percentage 0-100>,
  "bestMoment": { "quote": "exact REP line only (never PROSPECT)", "why": "why it worked" },
  "worstMoment": { "quote": "exact REP line only (never PROSPECT)", "why": "what went wrong" },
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
