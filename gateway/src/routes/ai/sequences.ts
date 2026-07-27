import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { generateSequence } from '../../services/step-content.service.js';

const schema = z.object({
  prospectName: z.string().min(1),
  prospectTitle: z.string().min(1),
  prospectCompany: z.string().min(1),
  prospectEmail: z.string().email().optional(),
  signal: z.string().optional(),
  socialProof: z.string().optional(),
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
  language: z.string().default('en'),
});

export async function sequencesRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/sequences', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    await enforceDemoLimit('emails', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    let result;
    try {
      // Prompt logic lives in step-content.service.ts (shared with Agent Creator
      // Email steps). Prompt text is unchanged from the previously shipped route.
      result = await generateSequence(tenant, body);
    } catch (err) {
      const code = (err as Error).message;
      if (code === 'SEQUENCE_PARSE_FAILED') {
        return reply.status(500).send({ error: 'Failed to parse sequence output. Please try again.' });
      }
      if (code === 'SEQUENCE_INCOMPLETE') {
        return reply.status(500).send({ error: 'Incomplete sequence returned. Please try again.' });
      }
      throw err;
    }

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'sequence_generated',
      feature: 'sequences',
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      aiProvider: result.provider,
      aiModel: result.model,
      metadata: {
        prospectCompany: body.prospectCompany,
        hasSignal: !!body.signal,
        hasSocialProof: !!body.socialProof,
        emailCount: 5,
        language: body.language,
        aiMs: result.aiMs,
      },
    });

    return reply.send({
      sequence: result.sequence,
      model: result.model,
    });
  });
}
