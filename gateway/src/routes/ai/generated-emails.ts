/**
 * A seller's own generated copy, and the verdict on it.
 *
 * Reads are scoped to `tenant_id` AND `user_id` in the service, so a wrong id
 * and another tenant's id both come back empty and both surface as 404 — saying
 * "forbidden" would confirm the row exists.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { ROLES } from '../../lib/roles.js';
import { createAppError } from '../../types/index.js';
import {
  getGeneratedEmail,
  listGeneratedEmails,
  recordVote,
} from '../../services/generated-email.service.js';
import { recordFeedback } from '../../services/feedback.service.js';

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional(),
  before: z.string().datetime().optional(),
  vote: z.enum(['liked', 'disliked', 'unvoted']).optional(),
});

const correctedEmailSchema = z.object({
  position: z.number().int().min(1).max(10),
  subject: z.string().max(500).optional(),
  body: z.string().min(1).max(20000),
});

const voteSchema = z.object({
  liked: z.boolean(),
  reason: z.string().max(1000).optional(),
  // What should have been written instead. Superadmin only — see below.
  correctedEmails: z.array(correctedEmailSchema).min(1).max(10).optional(),
});

export async function generatedEmailsRoutes(fastify: FastifyInstance) {
  fastify.get('/ai/generated-emails', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const query = listQuerySchema.parse(request.query);
    const items = await listGeneratedEmails({
      tenantId: request.tenant.id,
      userId: request.user.id,
      ...query,
    });
    return reply.send({ items });
  });

  fastify.get('/ai/generated-emails/:id', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const item = await getGeneratedEmail(id, request.tenant.id, request.user.id);
    if (!item) throw createAppError('NOT_FOUND', 'Generated email not found', 404);
    return reply.send(item);
  });

  fastify.post(
    '/ai/generated-emails/:id/vote',
    {
      preHandler: [requireTenantConsistency()],
      // Reviewers click through a list of drafts; generous but bounded, like
      // /ai/generation-feedback.
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = voteSchema.parse(request.body);

      // Rejected rather than stripped: a reviewer who typed out a rewrite and
      // got a silent 200 back would have no way to know it was discarded.
      if (body.correctedEmails && request.user.role !== ROLES.SUPERADMIN) {
        throw createAppError('FORBIDDEN', 'Only a super-admin may submit a corrected email', 403);
      }

      const updated = await recordVote({
        id,
        tenantId: request.tenant.id,
        userId: request.user.id,
        liked: body.liked,
        reason: body.reason?.trim() || null,
        correctedEmails: body.correctedEmails ?? null,
      });
      if (!updated) throw createAppError('NOT_FOUND', 'Generated email not found', 404);

      // The row carries the current verdict; the log carries every verdict. A
      // reviewer who likes a draft and later dislikes it has said two things.
      await recordFeedback({
        tenantId: request.tenant.id,
        userId: request.user.id,
        feature: updated.feature,
        action: body.liked ? 'liked' : 'disliked',
        generatedEmailId: updated.id,
        messageBriefId: updated.messageBriefId,
        campaignId: updated.campaignId,
        researchRunId: updated.researchRunId,
        signalId: updated.signalId,
        framework: updated.framework,
        admissionStatus: updated.admissionStatus,
        evidenceLevel: updated.evidenceLevel,
        reason: body.reason?.trim() || null,
        correctedText: body.correctedEmails
          ? body.correctedEmails.map((email) => email.body).join('\n\n---\n\n')
          : null,
      });

      return reply.send(updated);
    },
  );
}
