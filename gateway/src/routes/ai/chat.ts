import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getTrainPrompts, interpolate } from '../../services/train-prompts.service.js';

const messageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});

const DIFFICULTY_LABELS = { 1: 'warm', 2: 'realistic', 3: 'brutal' } as const;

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
}).optional();

const schema = z.object({
  callType: z.enum(['cold_call', 'discovery', 'demo', 'objection_handling', 'closing', 'negotiation']),
  persona: z.object({
    name: z.string(),
    title: z.string(),
    company: z.string(),
    personality: z.enum(['skeptical', 'friendly', 'busy', 'analytical', 'champion']).optional(),
  }),
  language: z.string().default('en'),
  difficulty: z.number().int().min(1).max(3).default(2),
  history: z.array(messageSchema),
  userMessage: z.string().min(1),
  turnIndex: z.number().int().min(0),
  campaignContext: campaignContextSchema,
});

export async function chatRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/chat', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const prompts = await getTrainPrompts(tenant.id);

    const difficultyLabel = DIFFICULTY_LABELS[body.difficulty as 1 | 2 | 3] ?? 'realistic';
    const matrixKey = `chat_matrix_${body.callType}_${difficultyLabel}` as keyof typeof prompts;
    const difficultyPrompt = prompts[matrixKey] ?? '';

    const personalityKey = body.persona.personality
      ? (`chat_personality_${body.persona.personality}` as keyof typeof prompts)
      : null;
    const personalityNote = personalityKey ? (prompts[personalityKey] ?? '') : '';

    const cc = body.campaignContext;
    const campaignNote = cc?.productName
      ? `\n\n## Campaign context (for realism — do NOT reveal this unprompted)\nThe rep is selling ${cc.productName}${cc.productDescription ? `, which ${cc.productDescription}` : ''}. You (the prospect) are not yet aware of their product — react naturally as they pitch it. You fit the profile of their ideal customer: ${[cc.icp?.industries?.join(', '), cc.icp?.companySizes?.join(', ')].filter(Boolean).join(' companies, ')}. ${cc.painPoints?.length ? `Your organisation likely feels these pressures: ${cc.painPoints.slice(0, 3).join('; ')}.` : ''}`
      : '';

    const systemPrompt =
      interpolate(prompts.chat_system, {
        name: body.persona.name,
        title: body.persona.title,
        company: body.persona.company,
        callType: body.callType.replace(/_/g, ' '),
        language: body.language,
        difficultyLabel,
        difficultyPrompt,
        personalityNote,
      }) + campaignNote;

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...body.history.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user' as const, content: body.userMessage },
    ];

    const aiResponse = await chatComplete(tenant.id, tenant.aiProvider, messages, {
      temperature: 0.8,
      maxTokens: 300,
    });

    // Parse warmth delta from response
    const warmthMatch = aiResponse.content.match(/WARMTH_DELTA:\s*(-?\d+(?:\.\d+)?)/);
    const warmthDelta = warmthMatch ? parseFloat(warmthMatch[1] ?? '0') : 0;
    const prospectResponse = aiResponse.content.replace(/\s*WARMTH_DELTA:.*$/m, '').trim();

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'call_turn',
      feature: 'train',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: tenant.aiProvider,
      aiModel: aiResponse.model,
      metadata: { turnIndex: body.turnIndex, callType: body.callType },
    });

    return reply.send({
      prospectResponse,
      warmthDelta,
      model: aiResponse.model,
    });
  });
}
