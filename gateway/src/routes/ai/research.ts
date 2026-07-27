import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getCampaign, saveCampaignResearch } from '../../services/campaign.service.js';
import {
  listResearchRuns,
  listResearchGroups,
  getResearchRun,
  deleteResearchRun,
  getRecentResearchForCompany,
  type ResearchRun,
} from '../../services/research.service.js';
import { generateResearch } from '../../services/research-generate.service.js';
import { createAppError } from '../../types/index.js';

const schema = z.object({
  company: z.string().min(1),
  prospectName: z.string().optional(),
  prospectUrl: z.string().url().optional(),
  campaignId: z.string().uuid().optional(),
  language: z.string().default('en'),
  forceRefresh: z.boolean().optional(),
});

// How long a cached run stays "fresh" enough to skip a new (paid) AI call.
const DEDUP_WINDOW_DAYS = 7;

/** Shape a persisted run into the result envelope the frontend expects. */
function runToResult(run: ResearchRun) {
  return {
    company: run.targetCompany,
    companyOverview: run.overview ?? '',
    outreachAngle: run.outreachAngle ?? '',
    signals: run.signals,
    asOf: run.asOf ?? undefined,
  };
}

export async function researchRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/research', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const campaign = body.campaignId ? await getCampaign(body.campaignId, tenant.id, user.id) : null;
    const campaignCtx = campaign?.context;

    // Dedup: serve a recent run (same user + same campaign context) without
    // spending an AI call or a demo credit.
    if (!body.forceRefresh) {
      const cached = await getRecentResearchForCompany(
        tenant.id,
        user.id,
        body.company,
        campaign?.id ?? null,
        DEDUP_WINDOW_DAYS,
      );
      if (cached) {
        if (campaign) {
          try {
            await saveCampaignResearch(tenant.id, campaign.id, {
              targetCompany: cached.targetCompany,
              prospectUrl: cached.prospectUrl,
              overview: cached.overview,
              signals: cached.signals,
              researchRunId: cached.id,
            });
          } catch (err) {
            request.log.error({ err, campaignId: campaign.id }, 'failed to persist campaign research (cache hit)');
          }
        }
        return reply.send({ data: runToResult(cached), model: cached.model, cached: true, runId: cached.id });
      }
    }

    await enforceDemoLimit('researches', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    // Shared generation core (prompt build, parse/repair, SSRF-guarded source
    // verification, research_run persistence). See research-generate.service.
    const out = await generateResearch({
      tenantId: tenant.id,
      userId: user.id,
      company: body.company,
      prospectName: body.prospectName ?? null,
      prospectUrl: body.prospectUrl ?? null,
      campaignId: campaign?.id ?? null,
      campaignCtx: campaignCtx ?? null,
      language: body.language,
    });

    if (!out) {
      throw createAppError('AI_BAD_OUTPUT', 'The AI returned an unexpected response. Please try again.', 502);
    }

    request.log.info(
      {
        company: body.company,
        citationCount: out.sources.length,
        signalCount: out.result.signals.length,
        verifiedCount: out.result.signals.filter((s) => s.verified).length,
      },
      'research citations collected',
    );

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'signal_researched',
      feature: 'research',
      tokensIn: out.tokensIn,
      tokensOut: out.tokensOut,
      aiProvider: out.provider,
      aiModel: out.model,
      metadata: {
        prospectCompany: body.company,
        signalCount: out.result.signals.length,
        strongSignals: out.result.signals.filter((s) => s.strength === 'strong').length,
        aiMs: out.aiMs,
      },
    });

    // Campaign asset persistence (when researching inside a campaign).
    if (campaign) {
      try {
        await saveCampaignResearch(tenant.id, campaign.id, {
          targetCompany: out.result.company || body.company,
          prospectUrl: body.prospectUrl ?? null,
          overview: out.result.companyOverview || null,
          signals: out.result.signals,
          researchRunId: out.runId,
        });
      } catch (err) {
        request.log.error({ err, campaignId: campaign.id }, 'failed to persist campaign research');
      }
    }

    return reply.send({ data: out.result, model: out.model, sources: out.sources, runId: out.runId ?? undefined });
  });

  // GET /ai/research/history — current user's past research runs, newest first
  fastify.get('/ai/research/history', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { tenant, user } = request;
    const query = request.query as { page?: string; limit?: string };
    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(parseInt(query.limit ?? '20', 10), 100);
    const result = await listResearchRuns(tenant.id, user.id, { page, limit });
    return reply.send(result);
  });

  // GET /ai/research/history/grouped — runs aggregated into one group per company
  fastify.get('/ai/research/history/grouped', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { tenant, user } = request;
    const query = request.query as { page?: string; limit?: string };
    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(parseInt(query.limit ?? '20', 10), 100);
    const result = await listResearchGroups(tenant.id, user.id, { page, limit });
    return reply.send(result);
  });

  // GET /ai/research/:id — single past research run
  fastify.get('/ai/research/:id', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const run = await getResearchRun(id, request.tenant.id, request.user.id);
    if (!run) throw createAppError('NOT_FOUND', 'Research run not found', 404);
    return reply.send(run);
  });

  // DELETE /ai/research/:id — remove a past research run
  fastify.delete('/ai/research/:id', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await deleteResearchRun(id, request.tenant.id, request.user.id);
    return reply.status(204).send();
  });
}
