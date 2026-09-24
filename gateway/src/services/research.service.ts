import { sql } from 'kysely';
import { getDb, json } from '../lib/db.js';
import type { ProspectProfile } from '../types/index.js';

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
  /** Provider profile facts fed to the model for this run, when the URL was a LinkedIn one. */
  prospectProfile: ProspectProfile | null;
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
    prospectProfile: (row.prospect_profile as ProspectProfile | null) ?? null,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : (row.created_at as string),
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
    prospectProfile: ProspectProfile | null;
  },
): Promise<ResearchRun> {
  const row = await getDb()
    .insertInto('research_runs')
    .values({
      tenant_id: tenantId,
      user_id: userId,
      target_company: payload.targetCompany,
      prospect_url: payload.prospectUrl,
      prospect_name: payload.prospectName,
      overview: payload.overview,
      outreach_angle: payload.outreachAngle,
      signals: json(payload.signals),
      sources: json(payload.sources),
      campaign_id: payload.campaignId,
      model: payload.model,
      as_of: payload.asOf,
      prospect_profile: payload.prospectProfile ? json(payload.prospectProfile) : null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return mapRow(row as unknown as Record<string, unknown>);
}

/**
 * `company` narrows the list to one account's runs — what a grouped history row expands into (A4).
 *
 * Matched on the *group key*, not on the display name. `list_research_groups` buckets by
 * `COALESCE(NULLIF(company_key, ''), lower(target_company))`, where `company_key` is a generated
 * column normalising the company name; a plain `target_company ilike` would leave "Acme, Inc." out
 * of the group formed around "Acme Inc" and a group of three would expand to two.
 */
export async function listResearchRuns(
  tenantId: string,
  userId: string,
  options: { page?: number; limit?: number; company?: string } = {},
): Promise<{ data: ResearchRun[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
  const offset = (page - 1) * limit;
  const db = getDb();

  let listQuery = db
    .selectFrom('research_runs')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId);

  let countQuery = db
    .selectFrom('research_runs')
    .select((eb) => eb.fn.countAll().as('count'))
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId);

  if (options.company) {
    const name = options.company;
    const sameGroup = sql<boolean>`
      COALESCE(NULLIF(company_key, ''), lower(target_company))
        = COALESCE(NULLIF(public.research_company_key(${name}), ''), lower(${name}))
    `;
    listQuery = listQuery.where(sameGroup);
    countQuery = countQuery.where(sameGroup);
  }

  const [rows, totalRow] = await Promise.all([
    listQuery.orderBy('created_at', 'desc').limit(limit).offset(offset).execute(),
    countQuery.executeTakeFirstOrThrow(),
  ]);

  return {
    data: rows.map((r) => mapRow(r as unknown as Record<string, unknown>)),
    total: Number(totalRow.count),
    page,
    limit,
  };
}

export interface ResearchRunGroup {
  company: string;
  runCount: number;
  latest: ResearchRun;
}

/**
 * Aggregate a user's research runs into one group per fuzzy company, newest
 * first, with a run count and the latest run (for one-click reopen). Grouping +
 * pagination run in SQL via the `list_research_groups` RPC, so this no longer
 * loads a capped 200-row window into memory (P6). The fuzzy-company
 * normalization lives in the `research_company_key` SQL function (migration
 * 0032), the single source of truth.
 */
export async function listResearchGroups(
  tenantId: string,
  userId: string,
  options: { page?: number; limit?: number } = {},
): Promise<{ data: ResearchRunGroup[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));

  const result = await sql<{
    company: string;
    run_count: number;
    latest: Record<string, unknown>;
    total_groups: number;
  }>`
    SELECT * FROM public.list_research_groups(
      ${tenantId}::uuid, ${userId}::uuid, ${limit}::int, ${(page - 1) * limit}::int
    )
  `.execute(getDb());

  const rows = result.rows;

  const groups: ResearchRunGroup[] = rows.map((r) => ({
    company: r.company,
    runCount: Number(r.run_count),
    latest: mapRow(r.latest),
  }));

  return { data: groups, total: Number(rows[0]?.total_groups ?? 0), page, limit };
}

export async function getResearchRun(
  id: string,
  tenantId: string,
  userId: string,
): Promise<ResearchRun | null> {
  const row = await getDb()
    .selectFrom('research_runs')
    .selectAll()
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .executeTakeFirst()
    .catch(() => undefined);

  if (!row) return null;
  return mapRow(row as unknown as Record<string, unknown>);
}

export async function deleteResearchRun(id: string, tenantId: string, userId: string): Promise<void> {
  await getDb()
    .deleteFrom('research_runs')
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .execute();
}

/**
 * Most recent run for a company within the tenant, scoped to the same user and
 * the same campaign context (standalone vs a specific campaign), if one exists
 * inside the freshness window. Used to skip a redundant (paid) AI call + demo-limit spend.
 *
 * The company is matched on `company_key`, the normalized form, not on the raw string the
 * caller typed. Matching the raw name meant "McDonald's" and "mcdonalds" were different
 * companies, so the same account was researched twice two minutes apart inside a 7-day window
 * — and `research_runs_company_key_idx`, which exists for exactly this lookup, went unused.
 * The expression mirrors the grouped-history query above so the dedup gate and the history the
 * user sees agree on what counts as the same company.
 *
 * **The campaign scoping is load-bearing — do not widen it.** Campaign context (product, pain
 * points, ICP) is interpolated into the research prompt, so a run made inside a campaign is
 * focused on selling that product and a standalone run is not. Serving one for the other would
 * return signals tuned to the wrong sale, and the saving would be indistinguishable from a bug.
 */
export async function getRecentResearchForCompany(
  tenantId: string,
  userId: string,
  company: string,
  campaignId: string | null,
  withinDays: number,
): Promise<ResearchRun | null> {
  const since = new Date(Date.now() - withinDays * 24 * 60 * 60 * 1000);

  let query = getDb()
    .selectFrom('research_runs')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .where(sql<boolean>`
      COALESCE(NULLIF(company_key, ''), lower(target_company))
        = COALESCE(NULLIF(public.research_company_key(${company}), ''), lower(${company}))
    `)
    .where('created_at', '>=', since);

  query = campaignId
    ? query.where('campaign_id', '=', campaignId)
    : query.where('campaign_id', 'is', null);

  const row = await query
    .orderBy('created_at', 'desc')
    .limit(1)
    .executeTakeFirst()
    .catch(() => undefined);

  if (!row) return null;
  return mapRow(row as unknown as Record<string, unknown>);
}
