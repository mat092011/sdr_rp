import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';

const messageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});

const schema = z.object({
  callType: z.enum(['cold_call', 'discovery', 'demo', 'objection_handling', 'closing']),
  persona: z.object({
    name: z.string(),
    title: z.string(),
    company: z.string(),
    personality: z.enum(['skeptical', 'friendly', 'busy', 'analytical', 'champion']).optional(),
  }),
  language: z.string().default('en'),
  history: z.array(messageSchema),
  userMessage: z.string().min(1),
  turnIndex: z.number().int().min(0),
});

const PERSONA_SYSTEM: Record<string, string> = {
  skeptical: 'You are skeptical and push back on claims. Ask for proof. Don\'t give in easily.',
  friendly: 'You are warm and open, but still professional. You engage genuinely.',
  busy: 'You are very busy and impatient. You cut conversations short. Make them get to the point.',
  analytical:
    'You are data-driven. You ask about metrics, ROI, and specifics. Vague claims don\'t impress you.',
  champion: 'You are interested and want to help the rep succeed. You offer insights about your org.',
};

export async function chatRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/chat', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const personalityNote = body.persona.personality
      ? PERSONA_SYSTEM[body.persona.personality] ?? ''
      : '';

    const systemPrompt = `You are roleplaying as ${body.persona.name}, ${body.persona.title} at ${body.persona.company}.
You are receiving a ${body.callType.replace('_', ' ')} call from a sales rep.
${personalityNote}

Respond naturally as this persona would. Keep responses concise (2-4 sentences max).
After your response, on a new line, output exactly: WARMTH_DELTA: <number from -2 to +2>
where negative means the call is going worse, positive means better.
Format: just the prospect's spoken words, then the WARMTH_DELTA line.`;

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
    const prospectResponse = aiResponse.content.replace(/\nWARMTH_DELTA:.*$/m, '').trim();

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
