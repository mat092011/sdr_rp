import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import {
  listCampaigns,
  getCampaign,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  listCampaignResearch,
  deleteCampaignResearch,
  listCampaignEmails,
  listCampaignReports,
  type CampaignContext,
} from '../../services/campaign.service.js';
import { listCapabilities, listProofUnits } from '../../services/capability.service.js';
import { evaluateCampaignReadiness } from '../../services/campaign-readiness.service.js';

const createBodySchema = z.object({
  name: z.string().min(1).max(200),
  goal: z.string().min(1).max(2000),
});

const updateBodySchema = z.object({
  name: z.string().min(1).max(200).optional(),
  status: z.enum(['draft', 'confirmed', 'active', 'completed']).optional(),
  goal: z.string().min(1).max(2000).optional(),
  context: z.record(z.unknown()).optional(),
  confirmedAt: z.string().optional(),
  outcome: z.enum(['successful', 'failed']).optional(),
  closeComment: z.string().max(2000).optional(),
  closedAt: z.string().optional(),
});

const listReportsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function campaignRoutes(fastify: FastifyInstance) {
  fastify.get('/campaigns', async (request, reply) => {
    const campaigns = await listCampaigns(request.tenant.id, request.user.id);
    return reply.send(campaigns);
  });

  fastify.post('/campaigns', async (request, reply) => {
    const { name, goal } = createBodySchema.parse(request.body);
    const campaign = await createCampaign(request.tenant.id, request.user.id, name, goal);
    return reply.status(201).send(campaign);
  });

  fastify.get('/campaigns/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const campaign = await getCampaign(id, request.tenant.id, request.user.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);
    return reply.send(campaign);
  });

  /**
   * GET /campaigns/:id/readiness — whether this campaign has the context
   * Generate needs, and which gap to close first.
   *
   * Separate from GET /campaigns/:id because it reads the capability registry and
   * proof library too, and the campaign object is fetched on paths that do not
   * need any of that.
   */
  fastify.get('/campaigns/:id/readiness', async (request, reply) => {
    const { id } = request.params as { id: string };
    const campaign = await getCampaign(id, request.tenant.id, request.user.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);

    const [capabilities, proofUnits] = await Promise.all([
      listCapabilities(request.tenant.id),
      listProofUnits(request.tenant.id),
    ]);

    return reply.send(
      evaluateCampaignReadiness(campaign.context, campaign.goal, capabilities, proofUnits),
    );
  });

  fastify.patch('/campaigns/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const updates = updateBodySchema.parse(request.body);
    const campaign = await updateCampaign(id, request.tenant.id, request.user.id, {
      ...updates,
      context: updates.context as CampaignContext | undefined,
    });
    return reply.send(campaign);
  });

  fastify.delete('/campaigns/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    await deleteCampaign(id, request.tenant.id, request.user.id);
    return reply.status(204).send();
  });

  fastify.get('/campaigns/:id/research', async (request, reply) => {
    const { id } = request.params as { id: string };
    const campaign = await getCampaign(id, request.tenant.id, request.user.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);
    const entries = await listCampaignResearch(id, request.tenant.id);
    return reply.send(entries);
  });

  fastify.delete('/campaigns/:id/research/:entryId', async (request, reply) => {
    const { id, entryId } = request.params as { id: string; entryId: string };
    const campaign = await getCampaign(id, request.tenant.id, request.user.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);
    await deleteCampaignResearch(entryId, id, request.tenant.id);
    return reply.status(204).send();
  });

  fastify.get('/campaigns/:id/emails', async (request, reply) => {
    const { id } = request.params as { id: string };
    const campaign = await getCampaign(id, request.tenant.id, request.user.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);
    const emails = await listCampaignEmails(id, request.tenant.id);
    return reply.send(emails);
  });

  fastify.get('/campaigns/:id/reports', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { page, limit } = listReportsQuerySchema.parse(request.query);
    const campaign = await getCampaign(id, request.tenant.id, request.user.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);
    const result = await listCampaignReports(id, request.tenant.id, { page, limit });
    return reply.send(result);
  });
}
