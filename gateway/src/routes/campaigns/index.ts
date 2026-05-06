import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import {
  listCampaigns,
  getCampaign,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  type CampaignContext,
} from '../../services/campaign.service.js';

const createBodySchema = z.object({
  name: z.string().min(1).max(200),
  goal: z.string().min(1).max(2000),
});

const updateBodySchema = z.object({
  name: z.string().min(1).max(200).optional(),
  status: z.enum(['draft', 'confirmed', 'active']).optional(),
  goal: z.string().min(1).max(2000).optional(),
  context: z.record(z.unknown()).optional(),
  confirmedAt: z.string().optional(),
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
    const campaign = await getCampaign(id, request.tenant.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);
    return reply.send(campaign);
  });

  fastify.patch('/campaigns/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const updates = updateBodySchema.parse(request.body);
    const campaign = await updateCampaign(id, request.tenant.id, {
      ...updates,
      context: updates.context as CampaignContext | undefined,
    });
    return reply.send(campaign);
  });

  fastify.delete('/campaigns/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    await deleteCampaign(id, request.tenant.id);
    return reply.status(204).send();
  });
}
