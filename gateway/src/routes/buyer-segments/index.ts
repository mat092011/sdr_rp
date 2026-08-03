/**
 * Tenant-admin management of the buyer segment registry.
 *
 * Same shape and same gating as the capability registry: reviewing is what makes
 * a row eligible at runtime, so writes require admin. A reviewed segment is a
 * claim about a stranger's job that the product will act on, which is exactly as
 * consequential as a claim about the product.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import { requireRole } from '../../plugins/guards.js';
import {
  listBuyerSegments,
  createBuyerSegment,
  updateBuyerSegment,
  setBuyerSegmentStatus,
  deleteBuyerSegment,
} from '../../services/buyer-segment.service.js';

const stringList = z.array(z.string().min(1).max(300)).max(50);

const segmentBody = z.object({
  name: z.string().min(1).max(200).optional(),
  buyerFunction: z.string().min(1).max(60).optional(),
  seniority: z.enum(['ic', 'manager', 'director', 'vp', 'c_level']).optional(),
  experience: z.enum(['new_in_seat', 'established', 'tenured', 'any']).optional(),
  // Generous limits: the whole point is a concrete scene, and a character cap
  // that forces "ramp is slow" defeats the feature.
  moment: z.string().max(2000).nullable().optional(),
  consequence: z.string().max(1000).nullable().optional(),
  ownedMetric: z.string().max(300).nullable().optional(),
  currentWorkaround: z.string().max(1000).nullable().optional(),
  theirWords: stringList.optional(),
  neverCallIt: stringList.optional(),
  urgentWhen: z.string().max(1000).nullable().optional(),
  notAFitWhen: stringList.optional(),
  triggerSignalTypes: z
    .array(
      z.enum([
        'hiring',
        'funding',
        'expansion',
        'new_product',
        'leadership_change',
        'layoffs',
        'competitive',
        'other',
      ]),
    )
    .max(8)
    .optional(),
  capabilityIds: z.array(z.string().uuid()).max(50).optional(),
  provenance: z.enum(['observed', 'operator_experience', 'hypothesis']).optional(),
  evidenceNote: z.string().max(2000).nullable().optional(),
});

const statusBody = z.object({ status: z.enum(['draft', 'reviewed', 'archived']) });
const listQuery = z.object({ status: z.enum(['draft', 'reviewed', 'archived']).optional() });

export async function buyerSegmentRoutes(fastify: FastifyInstance) {
  // Readable by any member: a seller benefits from seeing how their own company
  // describes the buyer, even though they cannot change it.
  fastify.get('/buyer-segments', async (request, reply) => {
    const { status } = listQuery.parse(request.query);
    return reply.send(await listBuyerSegments(request.tenant.id, { status }));
  });

  fastify.post('/buyer-segments', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const body = segmentBody.parse(request.body);
    if (!body.name) throw createAppError('VALIDATION_ERROR', 'name is required', 400);
    if (!body.buyerFunction) throw createAppError('VALIDATION_ERROR', 'buyerFunction is required', 400);
    if (!body.seniority) throw createAppError('VALIDATION_ERROR', 'seniority is required', 400);
    return reply.status(201).send(await createBuyerSegment(request.tenant.id, body));
  });

  fastify.patch('/buyer-segments/:id', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const updated = await updateBuyerSegment(id, request.tenant.id, segmentBody.parse(request.body));
    if (!updated) throw createAppError('NOT_FOUND', 'Buyer segment not found', 404);
    return reply.send(updated);
  });

  // Separate from PATCH for the same reason capabilities are: editing content
  // revokes review, so approving has to be its own deliberate act.
  fastify.post('/buyer-segments/:id/status', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { status } = statusBody.parse(request.body);
    const updated = await setBuyerSegmentStatus(id, request.tenant.id, status, request.user.id);
    if (!updated) throw createAppError('NOT_FOUND', 'Buyer segment not found', 404);
    return reply.send(updated);
  });

  fastify.delete('/buyer-segments/:id', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await deleteBuyerSegment(id, request.tenant.id);
    return reply.status(204).send();
  });
}
