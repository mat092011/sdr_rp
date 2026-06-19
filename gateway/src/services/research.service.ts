import { supabaseAdmin } from '../lib/supabase.js';

export interface ResearchSource {
  title: string;
  url: string;
}

export interface ResearchSignal {
  type: string;
  strength: 'strong' | 'medium' | 'weak';
  summary: string;
  suggestedFramework: 'A' | 'B' | 'C' | 'D';
  relevance: string;
  sources?: ResearchSource[];
  /** True when ≥1 source URL matched a real OpenAI web-search citation. */
  verified?: boolean;
}

export interface ResearchRun {
  id: string;
  tenantId: string;
  userId: string;
  targetCompany: string;
  prospectUrl: string | null;
  prospectName: string | null;
  overview: string | null;
  outreachAngle: string | null;
  signals: ResearchSignal[];
  sources: ResearchSource[];
  campaignId: string | null;
  model: string | null;
  asOf: string | null;
  createdAt: string;
}

function mapRow(row: Record<string, unknown>): ResearchRun {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    userId: row.user_id as string,
    targetCompany: row.target_company as string,
    prospectUrl: (row.prospect_url as string | null) ?? null,
    prospectName: (row.prospect_name as string | null) ?? null,
    overview: (row.overview as string | null) ?? null,
    outreachAngle: (row.outreach_angle as string | null) ?? null,
    signals: (row.signals as ResearchSignal[]) ?? [],
    sources: (row.sources as ResearchSource[]) ?? [],
    campaignId: (row.campaign_id as string | null) ?? null,
    model: (row.model as string | null) ?? null,
    asOf: (row.as_of as string | null) ?? null,
    createdAt: row.created_at as string,
  };
}

export async function saveResearchRun(
  tenantId: string,
  userId: string,
  payload: {
    targetCompany: string;
    prospectUrl: string | null;
    prospectName: string | null;
    overview: string | null;
    outreachAngle: string | null;
    signals: ResearchSignal[];
    sources: ResearchSource[];
    campaignId: string | null;
    model: string | null;
    asOf: string | null;
  },
): Promise<ResearchRun> {
  const { data, error } = await supabaseAdmin
    .from('research_runs')
    .insert({
      tenant_id: tenantId,
      user_id: userId,
      target_company: payload.targetCompany,
      prospect_url: payload.prospectUrl,
      prospect_name: payload.prospectName,
      overview: payload.overview,
      outreach_angle: payload.outreachAngle,
      signals: payload.signals,
      sources: payload.sources,
      campaign_id: payload.campaignId,
      model: payload.model,
      as_of: payload.asOf,
    })
    .select('*')
    .single();

  if (error) throw error;
  return mapRow(data as Record<string, unknown>);
}

export async function listResearchRuns(
  tenantId: string,
  userId: string,
  options: { page?: number; limit?: number } = {},
): Promise<{ data: ResearchRun[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const { data, error, count } = await supabaseAdmin
    .from('research_runs')
    .select('*', { count: 'exact' })
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw error;
  return {
    data: (data ?? []).map((r) => mapRow(r as Record<string, unknown>)),
    total: count ?? 0,
    page,
    limit,
  };
}

export interface ResearchRunGroup {
  company: string;
  runCount: number;
  latest: ResearchRun;
}

// Legal suffixes / generic tokens dropped so name variants collapse to one company.
const COMPANY_NOISE = new Set([
  'inc', 'llc', 'ltd', 'limited', 'gmbh', 'corp', 'corporation', 'co', 'plc',
  'sa', 'ag', 'nv', 'group', 'holding', 'holdings', 'technologies', 'technology', 'the',
]);

/** Normalize a company name for fuzzy grouping (e.g. "Palantir Technologies Inc." → "palantir"). */
function fuzzyCompanyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !COMPANY_NOISE.has(w))
    .join(' ')
    .trim();
}

/**
 * Aggregate a user's research runs into one group per fuzzy company, newest
 * first, with a run count and the latest run (for one-click reopen).
 */
export async function listResearchGroups(
  tenantId: string,
  userId: string,
  options: { page?: number; limit?: number } = {},
): Promise<{ data: ResearchRunGroup[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));

  const { data, error } = await supabaseAdmin
    .from('research_runs')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) throw error;

  const groups = new Map<string, ResearchRunGroup>();
  for (const row of data ?? []) {
    const run = mapRow(row as Record<string, unknown>);
    const key = fuzzyCompanyKey(run.targetCompany) || run.targetCompany.toLowerCase();
    const existing = groups.get(key);
    if (existing) {
      existing.runCount += 1; // rows are newest-first, so `latest` is already set
    } else {
      groups.set(key, { company: run.targetCompany, runCount: 1, latest: run });
    }
  }

  const all = [...groups.values()].sort(
    (a, b) => new Date(b.latest.createdAt).getTime() - new Date(a.latest.createdAt).getTime(),
  );
  const from = (page - 1) * limit;
  return { data: all.slice(from, from + limit), total: all.length, page, limit };
}

export async function getResearchRun(
  id: string,
  tenantId: string,
  userId: string,
): Promise<ResearchRun | null> {
  const { data, error } = await supabaseAdmin
    .from('research_runs')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .single();

  if (error || !data) return null;
  return mapRow(data as Record<string, unknown>);
}

export async function deleteResearchRun(id: string, tenantId: string, userId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('research_runs')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('user_id', userId);

  if (error) throw error;
}

/** Escape LIKE/ILIKE wildcards so a company name is matched literally. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Most recent run for a company within the tenant, scoped to the same user and
 * the same campaign context (standalone vs a specific campaign), if one exists
 * inside the freshness window. Scoping by campaign avoids serving a generic
 * standalone run when the caller is researching inside a campaign (and vice
 * versa). Used to skip a redundant (paid) AI call + demo-limit spend.
 */
export async function getRecentResearchForCompany(
  tenantId: string,
  userId: string,
  company: string,
  campaignId: string | null,
  withinDays: number,
): Promise<ResearchRun | null> {
  const since = new Date(Date.now() - withinDays * 24 * 60 * 60 * 1000).toISOString();
  let query = supabaseAdmin
    .from('research_runs')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .ilike('target_company', escapeLike(company))
    .gte('created_at', since);

  query = campaignId ? query.eq('campaign_id', campaignId) : query.is('campaign_id', null);

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  return mapRow(data as Record<string, unknown>);
}
