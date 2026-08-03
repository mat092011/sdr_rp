/**
 * Tenant-admin management of the capability registry and proof library.
 *
 * Reviewing is what makes a row eligible at runtime, so these routes are
 * role-gated: writes require admin, since an approved capability is a claim the
 * product will make to buyers on the tenant's behalf.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import { requireRole } from '../../plugins/guards.js';
import {
  listCapabilities,
  createCapability,
  updateCapability,
  setCapabilityStatus,
  deleteCapability,
  listProofUnits,
  createProofUnit,
  updateProofUnit,
  setProofStatus,
  deleteProofUnit,
} from '../../services/capability.service.js';

const stringList = z.array(z.string().min(1).max(200)).max(50);

const capabilityBody = z.object({
  name: z.string().min(1).max(200).optional(),
  supportedUsers: stringList.optional(),
  supportedSeniorities: stringList.optional(),
  supportedWorkflows: stringList.optional(),
  userAction: z.string().max(1000).nullable().optional(),
  systemAction: z.string().max(1000).nullable().optional(),
  output: z.string().max(1000).nullable().optional(),
  notSupported: stringList.optional(),
  approvedPhrases: stringList.optional(),
  requiresLeadTimeDays: z.number().int().min(0).max(3650).nullable().optional(),
  requiresProof: z.boolean().optional(),
});

const proofBody = z.object({
  actor: z.string().min(1).max(300).optional(),
  context: z.string().max(500).nullable().optional(),
  productAction: z.string().min(1).max(500).optional(),
  outcome: z.string().min(1).max(500).optional(),
  metricValue: z.number().nullable().optional(),
  metricComparator: z
    .enum(['approximately', 'almost', 'at_least', 'up_to', 'more_than'])
    .nullable()
    .optional(),
  metricUnit: z.string().max(50).nullable().optional(),
  sourceType: z.enum(['tenant_supplied', 'customer_approved', 'public_source']).optional(),
  sourceUrl: z.string().url().nullable().optional(),
  verified: z.boolean().optional(),
  allowedCapabilityIds: z.array(z.string().uuid()).max(50).optional(),
  comparableIndustries: stringList.optional(),
  comparableCompanySizes: stringList.optional(),
  prohibitedTransformations: stringList.optional(),
  bestFit: z.string().max(1000).nullable().optional(),
  neverUseFor: stringList.optional(),
});

const statusBody = z.object({ status: z.enum(['draft', 'reviewed', 'archived']) });
const listQuery = z.object({ status: z.enum(['draft', 'reviewed', 'archived']).optional() });

export async function capabilityRoutes(fastify: FastifyInstance) {
  // ── Capabilities ────────────────────────────────────────────────────────────

  // Readable by any member: sellers benefit from seeing what the product is
  // approved to claim, even though they cannot change it.
  fastify.get('/capabilities', async (request, reply) => {
    const { status } = listQuery.parse(request.query);
    return reply.send(await listCapabilities(request.tenant.id, { status }));
  });

  fastify.post('/capabilities', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const body = capabilityBody.parse(request.body);
    if (!body.name) throw createAppError('VALIDATION_ERROR', 'name is required', 400);
    return reply.status(201).send(await createCapability(request.tenant.id, body));
  });

  fastify.patch('/capabilities/:id', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const updated = await updateCapability(id, request.tenant.id, capabilityBody.parse(request.body));
    if (!updated) throw createAppError('NOT_FOUND', 'Capability not found', 404);
    return reply.send(updated);
  });

  // Separate from PATCH on purpose: editing content revokes review, so approving
  // must be its own deliberate act rather than a side effect of saving.
  fastify.post('/capabilities/:id/status', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { status } = statusBody.parse(request.body);
    const updated = await setCapabilityStatus(id, request.tenant.id, status, request.user.id);
    if (!updated) throw createAppError('NOT_FOUND', 'Capability not found', 404);
    return reply.send(updated);
  });

  fastify.delete('/capabilities/:id', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await deleteCapability(id, request.tenant.id);
    return reply.status(204).send();
  });

  // ── Proof units ─────────────────────────────────────────────────────────────

  fastify.get('/proof-units', async (request, reply) => {
    const { status } = listQuery.parse(request.query);
    return reply.send(await listProofUnits(request.tenant.id, { status }));
  });

  fastify.post('/proof-units', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const body = proofBody.parse(request.body);
    if (!body.actor || !body.productAction || !body.outcome) {
      throw createAppError('VALIDATION_ERROR', 'actor, productAction and outcome are required', 400);
    }
    return reply.status(201).send(await createProofUnit(request.tenant.id, body));
  });

  fastify.patch('/proof-units/:id', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const updated = await updateProofUnit(id, request.tenant.id, proofBody.parse(request.body));
    if (!updated) throw createAppError('NOT_FOUND', 'Proof unit not found', 404);
    return reply.send(updated);
  });

  fastify.post('/proof-units/:id/status', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { status } = statusBody.parse(request.body);
    const updated = await setProofStatus(id, request.tenant.id, status);
    if (!updated) throw createAppError('NOT_FOUND', 'Proof unit not found', 404);
    return reply.send(updated);
  });

  fastify.delete('/proof-units/:id', { preHandler: [requireRole('admin')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await deleteProofUnit(id, request.tenant.id);
    return reply.status(204).send();
  });
}
