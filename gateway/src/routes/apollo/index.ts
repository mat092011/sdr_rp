import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { resolveApolloKey, searchPeople } from '../../services/apollo.service.js';
import { importLeads, listLeads, setLeadResearchRun } from '../../services/campaign-leads.service.js';
import { getCampaign } from '../../services/campaign.service.js';
import { track } from '../../services/usage.service.js';
import { createAppError } from '../../types/index.js';

const searchSchema = z.object({
  titles: z.array(z.string()).optional(),
  industries: z.array(z.string()).optional(),
  companySizes: z.array(z.string()).optional(),
  locations: z.array(z.string()).optional(),
  domains: z.array(z.string()).optional(),
  page: z.number().int().min(1).optional(),
  perPage: z.number().int().min(1).max(100).optional(),
});

const leadSchema = z.object({
  apolloPersonId: z.string().nullable(),
  fullName: z.string().nullable(),
  title: z.string().nullable(),
  company: z.string().nullable(),
  companyDomain: z.string().nullable(),
  linkedinUrl: z.string().nullable(),
  location: z.string().nullable(),
});

const importSchema = z.object({
  leads: z.array(leadSchema).min(1).max(100),
});

export async function apolloRoutes(fastify: FastifyInstance) {
  // POST /apollo/search — search people in Apollo by ICP filters.
  fastify.post('/apollo/search', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const filters = searchSchema.parse(request.body);
    const apiKey = await resolveApolloKey(request.tenant.id);
    const result = await searchPeople(apiKey, filters);
    return reply.send(result);
  });

  // POST /campaigns/:id/leads/import — persist selected Apollo people as campaign leads.
  fastify.post(
    '/campaigns/:id/leads/import',
    { preHandler: [requireTenantConsistency()] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const campaign = await getCampaign(id, request.tenant.id, request.user.id);
      if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);

      const { leads } = importSchema.parse(request.body);
      const imported = await importLeads(request.tenant.id, id, leads);

      await track({
        tenantId: request.tenant.id,
        userId: request.user.id,
        eventType: 'leads_imported',
        feature: 'apollo',
        metadata: { campaignId: id, leadCount: imported.length, source: 'apollo' },
      });

      return reply.send({ data: imported, importedCount: imported.length });
    },
  );

  // GET /campaigns/:id/leads — list imported leads for a campaign.
  fastify.get(
    '/campaigns/:id/leads',
    { preHandler: [requireTenantConsistency()] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const campaign = await getCampaign(id, request.tenant.id, request.user.id);
      if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);

      const leads = await listLeads(request.tenant.id, id);
      return reply.send({ data: leads });
    },
  );

  // PATCH /campaigns/:id/leads/:leadId — link a lead to the research run it produced.
  fastify.patch(
    '/campaigns/:id/leads/:leadId',
    { preHandler: [requireTenantConsistency()] },
    async (request, reply) => {
      const { id, leadId } = request.params as { id: string; leadId: string };
      const campaign = await getCampaign(id, request.tenant.id, request.user.id);
      if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);

      const { researchRunId } = z
        .object({ researchRunId: z.string().uuid() })
        .parse(request.body);

      await setLeadResearchRun(request.tenant.id, leadId, researchRunId);
      return reply.send({ success: true });
    },
  );
}
