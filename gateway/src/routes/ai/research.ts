import dns from 'node:dns/promises';
import net from 'node:net';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import {
  enforceDemoLimit,
  enforceDemoUserQuota,
  enforceDemoUserTokenBudget,
  enforceTokenBudget,
} from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getCampaign, saveCampaignResearch } from '../../services/campaign.service.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { listCapabilities } from '../../services/capability.service.js';
import { listBuyerSegments } from '../../services/buyer-segment.service.js';
import { interpolate } from '../../services/train-prompts.service.js';
import { buildProfileContextBlock, enrichProspect } from '../../services/prospect-profile.service.js';
import {
  saveResearchRun,
  listResearchRuns,
  listResearchGroups,
  getResearchRun,
  deleteResearchRun,
  getRecentResearchForCompany,
  type ResearchRun,
} from '../../services/research.service.js';
import { createAppError } from '../../types/index.js';

const schema = z.object({
  company: z.string().min(1),
  prospectName: z.string().optional(),
  prospectUrl: z.string().url().optional(),
  campaignId: z.string().uuid().optional(),
  /**
   * The role being sold to. Research previously hunted company-level events with
   * no idea whose desk they land on, which is why it kept returning impeccably
   * sourced funding rounds nobody could act on.
   */
  targetRole: z.string().max(200).optional(),
  /**
   * The prospect's industry. Sibling contacts, live deals and account threads are
   * not reachable without a CRM, but the industry is — and an industry pattern
   * applied to a dated company fact is the one honest way to be relevant about a
   * buyer nobody has met.
   */
  targetIndustry: z.string().max(200).optional(),
  language: z.string().default('en'),
  forceRefresh: z.boolean().optional(),
});

// How long a cached run stays "fresh" enough to skip a new (paid) AI call.
const DEDUP_WINDOW_DAYS = 7;

const sourceSchema = z.object({ title: z.string(), url: z.string() });

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const researchResultSchema = z.object({
  company: z.string(),
  companyOverview: z.string().default(''),
  outreachAngle: z.string().default(''),
  asOf: isoDate.optional().catch(undefined),
  signals: z
    .array(
      z.object({
        // Server-assigned (see assignSignalIds). Optional here because the model
        // never supplies it and persisted pre-Phase-2 runs predate it.
        id: z.string().optional(),
        type: z.enum([
          'hiring',
          'funding',
          'expansion',
          'new_product',
          'leadership_change',
          'layoffs',
          'competitive',
          'other',
        ]).catch('other'),
        strength: z.enum(['strong', 'medium', 'weak']).catch('medium'),
        summary: z.string(),
        suggestedFramework: z.enum(['A', 'B', 'C', 'D']).catch('A'),
        relevance: z.string().default(''),
        sources: z.array(sourceSchema).optional(),
        verified: z.boolean().optional(),
        // ── Typed signal metadata (Phase 2) ──
        // Every field is lenient: a model that omits or malforms one should cost
        // that single field, never the whole research run.
        eventDate: isoDate.optional().catch(undefined),
        sourceQuality: z.enum(['primary', 'reputable_secondary', 'unknown']).catch('unknown'),
        directness: z.enum(['direct', 'adjacent', 'generic']).catch('generic'),
        candidateOwners: z.array(z.string()).default([]).catch([]),
        candidateWorkflows: z.array(z.string()).default([]).catch([]),
        whyNow: z.string().default('').catch(''),
        // What the event makes true for the buyer, which is the part that makes a
        // signal usable. "You were acquired" is a fact; "you completed an
        // acquisition, so onboarding new sites is live now" is personalisation.
        secondOrderConsequence: z.string().default('').catch(''),
        doesNotProve: z.array(z.string()).default([]).catch([]),
      }),
    )
    .default([]),
});

type ResearchResult = z.infer<typeof researchResultSchema>;

const languageDisplay = new Intl.DisplayNames(['en'], { type: 'language' });

/** Strip markdown code fences a model may wrap JSON in despite instructions. */
function stripFences(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

function tryParse(text: string): ResearchResult | null {
  let raw: unknown;
  try {
    raw = JSON.parse(stripFences(text));
  } catch {
    return null;
  }
  const parsed = researchResultSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Normalize a URL to host + pathname for citation matching. Drops query (OpenAI
 * citations carry a `?utm_source=openai` suffix the model doesn't echo), hash,
 * `www.`, and trailing slash so a clean model URL matches the real citation URL.
 */
function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/$/, '');
    return `${host}${path}`;
  } catch {
    const bare = url.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '');
    return (bare.split(/[?#]/)[0] ?? bare).replace(/\/$/, '');
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

const MAX_REDIRECTS = 3;

/**
 * Hard cap on the *total* time spent liveness-checking a research result's
 * sources. The response no longer waits for every URL: sources confirmed within
 * the budget get the Verified badge, the rest are treated as unverified (same as
 * dead URLs). Bounds p95 of /ai/research regardless of slow external hosts.
 */
const LIVENESS_TOTAL_BUDGET_MS = 3000;

/** True if an IPv4/IPv6 literal is loopback, private, link-local, or otherwise non-public. */
function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts as [number, number, number, number];
    if (a === 0 || a === 127 || a === 10) return true; // unspecified, loopback, private
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
    if (a === 192 && b === 168) return true; // 192.168/16
    if (a === 169 && b === 254) return true; // link-local + cloud metadata (169.254.169.254)
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
    return false;
  }
  if (version === 6) {
    const ip6 = ip.toLowerCase();
    if (ip6 === '::1' || ip6 === '::') return true; // loopback / unspecified
    const mapped = ip6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); // IPv4-mapped
    if (mapped?.[1]) return isPrivateIp(mapped[1]);
    if (/^fe[89ab]/.test(ip6)) return true; // fe80::/10 link-local
    const head = parseInt(ip6.split(':')[0] || '0', 16);
    if ((head & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
    return false;
  }
  return true; // not a valid IP literal → treat as unsafe
}

/**
 * SSRF guard: allow only http(s) on standard ports to a host that resolves
 * entirely to public IPs. Source URLs are model-generated (or seeded by a
 * prompt-injected company name) and could otherwise point at cloud metadata
 * (169.254.169.254) or internal services.
 */
async function isPublicHttpUrl(rawUrl: string): Promise<boolean> {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.port && u.port !== '80' && u.port !== '443') return false; // block odd ports

  const host = u.hostname.replace(/^\[|\]$/g, ''); // strip IPv6 brackets
  if (net.isIP(host)) return !isPrivateIp(host); // literal IP — don't trust DNS

  try {
    const records = await dns.lookup(host, { all: true });
    return records.length > 0 && records.every((r) => !isPrivateIp(r.address));
  } catch {
    return false;
  }
}

/**
 * One guarded request: validates the URL is public before each fetch and follows
 * redirects manually, re-validating every hop so a redirect can't escape to an
 * internal address. Returns the final response, or null if blocked/failed.
 * 4s cap per request via AbortSignal.timeout.
 */
async function guardedFetch(url: string, method: 'HEAD' | 'GET', headers: Record<string, string>) {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await isPublicHttpUrl(current))) return null;
    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await fetch(current, { method, redirect: 'manual', headers, signal: AbortSignal.timeout(4000) });
    } catch {
      return null;
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return res;
      current = new URL(loc, current).toString();
      continue;
    }
    return res;
  }
  return null;
}

/**
 * Confirm a URL resolves to a real page (status < 400). HEAD first (cheap); on
 * throw or a method-blocking status (403/405) retry with GET. Any error/timeout
 * — or a URL that fails the SSRF guard — counts as not-live (no request made).
 */
async function checkUrlLiveness(url: string): Promise<boolean> {
  const headers = { 'user-agent': 'Mozilla/5.0 (compatible; NeuroboundBot/1.0)' };
  const head = await guardedFetch(url, 'HEAD', headers);
  if (head) {
    if (head.status < 400) return true;
    if (head.status !== 403 && head.status !== 405) return false;
  }
  const get = await guardedFetch(url, 'GET', headers);
  return get ? get.status < 400 : false;
}

/**
 * Mark each signal `verified` when ≥1 of its sources is real: either the URL
 * resolves live (server-side liveness check) or its host matches a real OpenAI
 * url_citation (bonus, covers pages that block bots). Sources are kept either
 * way so chips + the "All sources" footer still render; only the green
 * "Verified" badge depends on a real source, so fabricated/dead URLs can't earn it.
 */
async function verifySignals(result: ResearchResult, citations: { url: string }[]): Promise<ResearchResult> {
  const citationHosts = new Set(citations.map((c) => hostOf(c.url)).filter(Boolean));

  // Liveness-check every unique source URL once, in parallel, but cap the total
  // wait: liveUrls fills in as each check resolves, so whatever confirmed before
  // the budget elapses still counts; the rest stay unverified.
  const uniqueUrls = [...new Set(result.signals.flatMap((s) => (s.sources ?? []).map((src) => src.url)))];
  const liveUrls = new Set<string>();
  const livenessAll = Promise.all(
    uniqueUrls.map(async (url) => {
      if (await checkUrlLiveness(url)) liveUrls.add(normalizeUrl(url));
    }),
  );
  await Promise.race([
    livenessAll,
    new Promise((resolve) => setTimeout(resolve, LIVENESS_TOTAL_BUDGET_MS)),
  ]);

  return {
    ...result,
    signals: result.signals.map((sig) => {
      const sources = sig.sources ?? [];
      const verified = sources.some((s) => liveUrls.has(normalizeUrl(s.url)) || citationHosts.has(hostOf(s.url)));
      return { ...sig, sources, verified };
    }),
  };
}

/**
 * Give every signal a stable id before it is persisted, so Generate can later
 * reference the exact researched signal instead of a copied summary string.
 *
 * Assigned here rather than asked of the model: ids must be unique and stable,
 * and a model will happily repeat or invent them.
 */
function assignSignalIds(result: ResearchResult): ResearchResult {
  return {
    ...result,
    signals: result.signals.map((sig) => (sig.id ? sig : { ...sig, id: crypto.randomUUID() })),
  };
}

/**
 * Shape a persisted run into the result envelope the frontend expects.
 *
 * Runs created before Phase 2 have no signal ids. Backfill them positionally so
 * an old run opened from history is still selectable in Generate — the index is
 * stable for a given stored run because the array is never mutated.
 */
function runToResult(run: ResearchRun) {
  return {
    company: run.targetCompany,
    companyOverview: run.overview ?? '',
    outreachAngle: run.outreachAngle ?? '',
    signals: run.signals.map((sig, i) =>
      (sig as { id?: string }).id ? sig : { ...sig, id: `legacy-${i}` },
    ),
    asOf: run.asOf ?? undefined,
  };
}

/**
 * Public LinkedIn facts for the submitted profile URL, when the tenant has the
 * feature on. Off by default: every lookup spends the tenant's own Apollo credits.
 */
async function resolveProspectProfile(request: FastifyRequest, body: { prospectUrl?: string; company: string }) {
  if (!body.prospectUrl) return null;
  if (request.tenant.settings.features?.linkedinEnrichment !== true) return null;
  return enrichProspect(request.tenant.id, body.prospectUrl, body.company);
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
        // Replay campaign persistence so the campaign still receives the asset.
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
        return reply.send({
          data: runToResult(cached),
          model: cached.model,
          cached: true,
          runId: cached.id,
          // Replayed from the run, not re-fetched — a cache hit must not spend an Apollo credit.
          prospectProfile: cached.prospectProfile,
        });
      }
    }

    await enforceDemoLimit('researches', request, reply);
    if (reply.sent) return;
    await enforceDemoUserQuota('researches', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    // What this tenant can actually serve, in their own words. Research invents
    // `candidateWorkflows` from the event alone and Generate then matches them
    // against `supported_workflows`; two vocabularies authored by parties that
    // never see each other only line up by luck. Supplying the real one turns
    // that lottery into a lookup.
    const [reviewedCapabilities, reviewedSegments] = await Promise.all([
      listCapabilities(tenant.id, { status: 'reviewed' }),
      listBuyerSegments(tenant.id, { status: 'reviewed' }),
    ]);
    const workflowVocabulary = [...new Set(reviewedCapabilities.flatMap((c) => c.supportedWorkflows))];
    const triggerTypes = [...new Set(reviewedSegments.flatMap((sg) => sg.triggerSignalTypes))];
    const segmentRoles = [...new Set(reviewedSegments.map((sg) => sg.name))];
    // Resolved after the demo/token gates, so a demo user's daily limit also caps
    // the Apollo spend. Never throws: research completes with or without it.
    const prospectProfile = await resolveProspectProfile(request, body);

    const contextLines = [
      `Company: ${body.company}`,
      body.prospectName ? `Prospect: ${body.prospectName}` : '',
      body.targetRole ? `Target role — find signals that land on this person's desk: ${body.targetRole}` : '',
      body.targetIndustry
        ? `Industry: ${body.targetIndustry}. Alongside company events, look for shifts in this industry that change how this role works — regulation, buyer behaviour, hiring patterns, tooling norms, cost pressure. An industry pattern is not a company fact and must never be reported as one, but it is legitimate background for why a dated company event matters now.`
        : '',
      body.prospectUrl ? `Profile URL: ${body.prospectUrl}` : '',
      prospectProfile ? buildProfileContextBlock(prospectProfile) : '',
      campaignCtx?.productName ? `\nProduct being sold: ${campaignCtx.productName}` : '',
      campaignCtx?.productDescription ? `Product description: ${campaignCtx.productDescription}` : '',
      campaignCtx?.painPoints?.length ? `Pain points addressed: ${campaignCtx.painPoints.join(', ')}` : '',
      campaignCtx?.icp?.industries?.length ? `Target industries: ${campaignCtx.icp.industries.join(', ')}` : '',
      campaignCtx ? '\nFocus signals that are most relevant to selling this specific product to this type of buyer.' : '',
      workflowVocabulary.length
        ? `\nWork this seller can actually support: ${workflowVocabulary.join('; ')}\nWhen a signal touches one of these, use that exact wording in candidateWorkflows so it can be matched. Add your own wording only for work not on the list.`
        : '',
      triggerTypes.length
        ? `Event types this seller's buyers respond to: ${triggerTypes.join(', ')}. Prefer these when they are genuinely present; do not manufacture them.`
        : '',
      segmentRoles.length ? `Buyer segments this seller sells to: ${segmentRoles.join('; ')}` : '',
    ].filter(Boolean).join('\n');

    const prompts = getAiPrompts();
    const today = new Date().toISOString().slice(0, 10);
    // The seller's own account of itself, from the reviewed registry rather than
    // the marketing blurb — same reason generation stopped reading tenants.about.
    const systemPrompt = interpolate(prompts.research_system ?? '', {
      today,
      tenantContext: reviewedCapabilities.length
        ? reviewedCapabilities.map((c) => c.name).join('; ')
        : tenant.about ?? '',
    }, 'research_system');
    const languageName = languageDisplay.of(body.language) ?? 'English';
    const languageInstruction = `\n\nWrite all human-readable text fields (companyOverview, outreachAngle, signals[].summary, signals[].relevance) in ${languageName}. Keep JSON keys, source URLs, and enum values (strength: strong|medium|weak; suggestedFramework: A|B|C|D; signal type slugs) in English.`;
    const baseUserPrompt = interpolate(prompts.research_user_template ?? '', { context: contextLines, today }, 'research_user_template') + languageInstruction;

    // One paid web search. On bad/truncated JSON, repair cheaply with CHAT_MODEL
    // (no second web search) — reformat only, never add facts.
    const t0 = Date.now();
    const aiResponse = await aiApi.research(tenant.id, systemPrompt, baseUserPrompt);
    if (aiResponse.incomplete) {
      request.log.warn({ company: body.company }, 'research response truncated (max_output_tokens) — attempting repair');
    }
    let parsed = tryParse(aiResponse.content);
    if (!parsed) {
      const repairResponse = await aiApi.generateText(
        tenant.id,
        [
          {
            role: 'system',
            content:
              'You reformat text into valid JSON. Do NOT add, remove, or invent any facts or sources — only restructure the given content into the required JSON object.',
          },
          { role: 'user', content: `${baseUserPrompt}\n\nReformat the following into the required JSON object only:\n\n${aiResponse.content}` },
        ],
        { expectJson: true, temperature: 0, maxTokens: 4096 },
      );
      parsed = tryParse(repairResponse.content);
    }
    const aiMs = Date.now() - t0;

    if (!parsed) {
      throw createAppError('AI_BAD_OUTPUT', 'The AI returned an unexpected response. Please try again.', 502);
    }

    // Mark signals backed by a real (live or cited) source as verified, then
    // stamp ids so the run can be referenced signal-by-signal downstream.
    parsed = await verifySignals(parsed, aiResponse.sources);
    parsed = assignSignalIds(parsed);
    request.log.info(
      {
        company: body.company,
        citationCount: aiResponse.sources.length,
        signalCount: parsed.signals.length,
        verifiedCount: parsed.signals.filter((s) => s.verified).length,
      },
      'research citations collected',
    );

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'signal_researched',
      feature: 'research',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      costUsd: aiResponse.costUsd,
      aiProvider: aiResponse.provider,
      aiModel: aiResponse.model,
      metadata: {
        prospectCompany: body.company,
        signalCount: parsed.signals.length,
        strongSignals: parsed.signals.filter((s) => s.strength === 'strong').length,
        aiMs,
        profileEnriched: prospectProfile !== null,
        ...(prospectProfile ? { profileKind: prospectProfile.kind } : {}),
      },
    });

    // Persist standalone history (always) + campaign asset (when in a campaign).
    let savedRunId: string | null = null;
    try {
      const savedRun = await saveResearchRun(tenant.id, user.id, {
        targetCompany: parsed.company || body.company,
        prospectUrl: body.prospectUrl ?? null,
        prospectName: body.prospectName ?? null,
        overview: parsed.companyOverview || null,
        outreachAngle: parsed.outreachAngle || null,
        signals: parsed.signals,
        sources: aiResponse.sources,
        campaignId: campaign?.id ?? null,
        model: aiResponse.model,
        asOf: parsed.asOf ?? null,
        prospectProfile,
      });
      savedRunId = savedRun.id;
    } catch (err) {
      request.log.error({ err }, 'failed to persist research run');
    }

    if (campaign) {
      try {
        await saveCampaignResearch(tenant.id, campaign.id, {
          targetCompany: parsed.company || body.company,
          prospectUrl: body.prospectUrl ?? null,
          overview: parsed.companyOverview || null,
          signals: parsed.signals,
          researchRunId: savedRunId,
        });
      } catch (err) {
        request.log.error({ err, campaignId: campaign.id }, 'failed to persist campaign research');
      }
    }

    return reply.send({
      data: parsed,
      model: aiResponse.model,
      sources: aiResponse.sources,
      runId: savedRunId ?? undefined,
      prospectProfile,
    });
  });

  // GET /ai/research/history — current user's past research runs, newest first
  fastify.get('/ai/research/history', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { tenant, user } = request;
    const query = request.query as { page?: string; limit?: string; company?: string };
    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(parseInt(query.limit ?? '20', 10), 100);
    // `company` is what a grouped history row expands into (A4).
    const result = await listResearchRuns(tenant.id, user.id, { page, limit, company: query.company });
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
