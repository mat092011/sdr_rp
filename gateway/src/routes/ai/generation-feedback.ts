/**
 * Records what the seller did with a generated email.
 *
 * The edit ratio is computed server-side from the original and edited text
 * rather than trusted from the client: a number the browser supplies is a number
 * that can drift with any UI change, and this one is meant to be comparable
 * across months of data.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { recordFeedback, editRatio } from '../../services/feedback.service.js';

const schema = z.object({
  feature: z.enum(['generate', 'sequences']),
  // 'liked'/'disliked' come from the vote route; the rest are recorded here.
  // 'accepted'/'discarded' are retired but still accepted — an old client tab
  // must not start failing mid-session.
  action: z.enum([
    'accepted',
    'edited',
    'regenerated',
    'discarded',
    'copied',
    'sent',
    'alternative_selected',
    'liked',
    'disliked',
  ]),
  campaignId: z.string().uuid().optional(),
  researchRunId: z.string().uuid().optional(),
  signalId: z.string().optional(),
  capabilityId: z.string().uuid().optional(),
  proofId: z.string().uuid().optional(),
  framework: z.string().max(4).optional(),
  // Links the action to the exact evidence decision that produced the copy.
  messageBriefId: z.string().uuid().optional(),
  // Links it to the copy itself.
  generatedEmailId: z.string().uuid().optional(),
  variantIndex: z.number().int().min(0).max(5).optional(),
  admissionStatus: z.string().max(64).optional(),
  evidenceLevel: z.string().max(16).optional(),
  // Both are needed to measure how much changed; capped to keep the diff bounded.
  originalText: z.string().max(20000).optional(),
  editedText: z.string().max(20000).optional(),
  reason: z.string().max(1000).optional(),
});

export async function generationFeedbackRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/ai/generation-feedback',
    {
      preHandler: [requireTenantConsistency()],
      // Sellers click these repeatedly while iterating; generous but bounded.
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = schema.parse(request.body);
      const { tenant, user } = request;

      const ratio =
        body.action === 'edited' && body.originalText !== undefined && body.editedText !== undefined
          ? editRatio(body.originalText, body.editedText)
          : null;

      await recordFeedback({
        tenantId: tenant.id,
        userId: user.id,
        feature: body.feature,
        action: body.action,
        campaignId: body.campaignId,
        researchRunId: body.researchRunId,
        signalId: body.signalId,
        capabilityId: body.capabilityId,
        proofId: body.proofId,
        framework: body.framework,
        admissionStatus: body.admissionStatus,
        evidenceLevel: body.evidenceLevel,
        editRatio: ratio,
        reason: body.reason,
        messageBriefId: body.messageBriefId,
        variantIndex: body.variantIndex,
        generatedEmailId: body.generatedEmailId,
      });

      // 202: the event is recorded best-effort and the client has nothing to do
      // with the result. recordFeedback never throws, so a lost row does not
      // surface as a failed user action.
      return reply.status(202).send({ recorded: true, editRatio: ratio });
    },
  );
}
