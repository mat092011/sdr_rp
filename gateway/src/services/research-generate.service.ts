// Shared research generation — the core of POST /ai/research, extracted so the
// Agent Creator executor can run fresh single-run research too (not just reuse a
// cached run). Moved VERBATIM from routes/ai/research.ts: prompt build, JSON
// parse/repair, the SSRF-guarded source liveness verification, and persistence.
// Behaviour is unchanged; the route now imports from here.
//
// SECURITY: the SSRF guard (isPublicHttpUrl/guardedFetch) is load-bearing —
// source URLs are model-generated and could point at cloud metadata or internal
// hosts. Do not weaken it.

import dns from 'node:dns/promises';
import net from 'node:net';
import { z } from 'zod';
import { aiApi } from './ai/ai-api.service.js';
import { getAiPrompts } from './ai-prompts.service.js';
import { interpolate } from './train-prompts.service.js';
import { saveResearchRun } from './research.service.js';
import { logger } from '../lib/logger.js';
import type { CampaignContext } from './campaign.service.js';

const sourceSchema = z.object({ title: z.string(), url: z.string() });
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const researchResultSchema = z.object({
  company: z.string(),
  companyOverview: z.string().default(''),
  outreachAngle: z.string().default(''),
  asOf: isoDate.optional().catch(undefined),
  signals: z
    .array(
      z.object({
        type: z
          .enum(['hiring', 'funding', 'expansion', 'new_product', 'leadership_change', 'layoffs', 'competitive', 'other'])
          .catch('other'),
        strength: z.enum(['strong', 'medium', 'weak']).catch('medium'),
        summary: z.string(),
        suggestedFramework: z.enum(['A', 'B', 'C', 'D']).catch('A'),
        relevance: z.string().default(''),
        sources: z.array(sourceSchema).optional(),
        verified: z.boolean().optional(),
      }),
    )
    .default([]),
});

export type ResearchResult = z.infer<typeof researchResultSchema>;

const languageDisplay = new Intl.DisplayNames(['en'], { type: 'language' });

/** Strip markdown code fences a model may wrap JSON in despite instructions. */
function stripFences(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

export function tryParse(text: string): ResearchResult | null {
  let raw: unknown;
  try {
    raw = JSON.parse(stripFences(text));
  } catch {
    return null;
  }
  const parsed = researchResultSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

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
const LIVENESS_TOTAL_BUDGET_MS = 3000;

/** True if an IPv4/IPv6 literal is loopback, private, link-local, or otherwise non-public. */
function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts as [number, number, number, number];
    if (a === 0 || a === 127 || a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (version === 6) {
    const ip6 = ip.toLowerCase();
    if (ip6 === '::1' || ip6 === '::') return true;
    const mapped = ip6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped?.[1]) return isPrivateIp(mapped[1]);
    if (/^fe[89ab]/.test(ip6)) return true;
    const head = parseInt(ip6.split(':')[0] || '0', 16);
    if ((head & 0xfe00) === 0xfc00) return true;
    return false;
  }
  return true;
}

async function isPublicHttpUrl(rawUrl: string): Promise<boolean> {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.port && u.port !== '80' && u.port !== '443') return false;

  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return !isPrivateIp(host);

  try {
    const records = await dns.lookup(host, { all: true });
    return records.length > 0 && records.every((r) => !isPrivateIp(r.address));
  } catch {
    return false;
  }
}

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

export async function verifySignals(result: ResearchResult, citations: { url: string }[]): Promise<ResearchResult> {
  const citationHosts = new Set(citations.map((c) => hostOf(c.url)).filter(Boolean));
  const uniqueUrls = [...new Set(result.signals.flatMap((s) => (s.sources ?? []).map((src) => src.url)))];
  const liveUrls = new Set<string>();
  const livenessAll = Promise.all(
    uniqueUrls.map(async (url) => {
      if (await checkUrlLiveness(url)) liveUrls.add(normalizeUrl(url));
    }),
  );
  await Promise.race([livenessAll, new Promise((resolve) => setTimeout(resolve, LIVENESS_TOTAL_BUDGET_MS))]);

  return {
    ...result,
    signals: result.signals.map((sig) => {
      const sources = sig.sources ?? [];
      const verified = sources.some((s) => liveUrls.has(normalizeUrl(s.url)) || citationHosts.has(hostOf(s.url)));
      return { ...sig, sources, verified };
    }),
  };
}

export interface GenerateResearchInput {
  tenantId: string;
  userId: string;
  company: string;
  prospectName?: string | null;
  prospectUrl?: string | null;
  campaignId?: string | null;
  campaignCtx?: CampaignContext | null;
  language?: string;
}

export interface GenerateResearchOutput {
  result: ResearchResult;
  runId: string | null;
  model: string;
  provider: string;
  tokensIn: number;
  tokensOut: number;
  aiMs: number;
  sources: { url: string; title?: string }[];
  incomplete?: boolean;
}

/**
 * Run one web-grounded research pass for a company and persist it as a
 * research_run. Throws AI_BAD_OUTPUT (via the caller's error mapping) if the
 * model output can't be parsed even after repair. Does NOT enforce demo limits,
 * dedup, usage tracking, or campaign persistence — those stay with the caller.
 */
export async function generateResearch(input: GenerateResearchInput): Promise<GenerateResearchOutput | null> {
  const { tenantId, userId, company, prospectName, prospectUrl, campaignCtx } = input;

  const contextLines = [
    `Company: ${company}`,
    prospectName ? `Prospect: ${prospectName}` : '',
    prospectUrl ? `Profile URL: ${prospectUrl}` : '',
    campaignCtx?.productName ? `\nProduct being sold: ${campaignCtx.productName}` : '',
    campaignCtx?.productDescription ? `Product description: ${campaignCtx.productDescription}` : '',
    campaignCtx?.painPoints?.length ? `Pain points addressed: ${campaignCtx.painPoints.join(', ')}` : '',
    campaignCtx?.icp?.industries?.length ? `Target industries: ${campaignCtx.icp.industries.join(', ')}` : '',
    campaignCtx ? '\nFocus signals that are most relevant to selling this specific product to this type of buyer.' : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompts = await getAiPrompts();
  const today = new Date().toISOString().slice(0, 10);
  const systemPrompt = interpolate(prompts.research_system ?? '', { today });
  const languageName = languageDisplay.of(input.language ?? 'en') ?? 'English';
  const languageInstruction = `\n\nWrite all human-readable text fields (companyOverview, outreachAngle, signals[].summary, signals[].relevance) in ${languageName}. Keep JSON keys, source URLs, and enum values (strength: strong|medium|weak; suggestedFramework: A|B|C|D; signal type slugs) in English.`;
  const baseUserPrompt = interpolate(prompts.research_user_template ?? '', { context: contextLines, today }) + languageInstruction;

  const t0 = Date.now();
  const aiResponse = await aiApi.research(tenantId, systemPrompt, baseUserPrompt);
  let parsed = tryParse(aiResponse.content);
  if (!parsed) {
    const repair = await aiApi.generateText(
      tenantId,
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
    parsed = tryParse(repair.content);
  }
  const aiMs = Date.now() - t0;
  if (!parsed) return null;

  parsed = await verifySignals(parsed, aiResponse.sources);

  let runId: string | null = null;
  try {
    const savedRun = await saveResearchRun(tenantId, userId, {
      targetCompany: parsed.company || company,
      prospectUrl: prospectUrl ?? null,
      prospectName: prospectName ?? null,
      overview: parsed.companyOverview || null,
      outreachAngle: parsed.outreachAngle || null,
      signals: parsed.signals,
      sources: aiResponse.sources,
      campaignId: input.campaignId ?? null,
      model: aiResponse.model,
      asOf: parsed.asOf ?? null,
    });
    runId = savedRun.id;
  } catch (err) {
    logger.error({ err, company }, 'failed to persist research run (generateResearch)');
  }

  return {
    result: parsed,
    runId,
    model: aiResponse.model,
    provider: aiResponse.provider,
    tokensIn: aiResponse.tokensIn,
    tokensOut: aiResponse.tokensOut,
    aiMs,
    sources: aiResponse.sources,
    incomplete: aiResponse.incomplete,
  };
}
