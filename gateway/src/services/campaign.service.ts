import type { Updateable } from 'kysely';
import { getDb, json } from '../lib/db.js';
import { createAppError } from '../types/index.js';
import type { CampaignEmail, CampaignResearchEntry, CampaignStatus } from '../types/index.js';
import type { CampaignTable } from '../types/db.js';

export interface CampaignIcp {
  industries: string[];
  companySizes: string[];
  titles: string[];
  geographies: string[];
  other: string | null;
}

export interface CampaignContext {
  productName: string | null;
  productDescription: string | null;
  productCapabilities: string[];
  painPoints: string[];
  averageContractValue: string | null;
  dealCycleLength: string | null;
  icp: CampaignIcp;
  bestPractices: string | null;
  commonObjections: string[];
  competitiveLandscape: string | null;
  toneStyle: string | null;
  userNotes: string | null;
}

export type CampaignOutcome = 'successful' | 'failed';

export type CampaignQuestionKind = 'single' | 'multi';

export interface CampaignQuestion {
  field: string;
  kind: CampaignQuestionKind;
  choices: string[];
  allowCustom: boolean;
}

export const MULTI_FIELDS = new Set([
  'productCapabilities',
  'painPoints',
  'commonObjections',
  'icp.industries',
  'icp.companySizes',
  'icp.titles',
  'icp.geographies',
]);

export const SINGLE_FIELDS = new Set([
  'productName',
  'productDescription',
  'averageContractValue',
  'dealCycleLength',
  'bestPractices',
  'competitiveLandscape',
  'toneStyle',
  'icp.other',
]);

export interface Campaign {
  id: string;
  tenantId: string;
  userId: string;
  name: string;
  status: CampaignStatus;
  goal: string | null;
  context: CampaignContext;
  chatHistory: { role: 'user' | 'assistant'; content: string }[];
  summary: string | null;
  confirmedAt: string | null;
  outcome: CampaignOutcome | null;
  closeComment: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const EMPTY_CONTEXT: CampaignContext = {
  productName: null,
  productDescription: null,
  productCapabilities: [],
  painPoints: [],
  averageContractValue: null,
  dealCycleLength: null,
  icp: { industries: [], companySizes: [], titles: [], geographies: [], other: null },
  bestPractices: null,
  commonObjections: [],
  competitiveLandscape: null,
  toneStyle: null,
  userNotes: null,
};

// pg returns timestamptz as Date and numeric as string; the API contract is ISO strings.
function toIso(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : value;
}

function mapRow(row: Record<string, unknown>): Campaign {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    userId: row.user_id as string,
    name: row.name as string,
    status: row.status as CampaignStatus,
    goal: (row.goal as string | null) ?? null,
    context: { ...EMPTY_CONTEXT, ...((row.context as Partial<CampaignContext> | null) ?? {}) },
    chatHistory: (row.chat_history as Campaign['chatHistory']) ?? [],
    summary: (row.summary as string | null) ?? null,
    confirmedAt: toIso(row.confirmed_at as Date | string | null),
    outcome: (row.outcome as CampaignOutcome | null) ?? null,
    closeComment: (row.close_comment as string | null) ?? null,
    closedAt: toIso(row.closed_at as Date | string | null),
    createdAt: toIso(row.created_at as Date | string) as string,
    updatedAt: toIso(row.updated_at as Date | string) as string,
  };
}

export async function listCampaigns(tenantId: string, userId: string): Promise<Campaign[]> {
  const rows = await getDb()
    .selectFrom('campaigns')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .orderBy('updated_at', 'desc')
    .execute();

  return rows.map((r) => mapRow(r as unknown as Record<string, unknown>));
}

export async function getCampaign(
  id: string,
  tenantId: string,
  userId: string,
): Promise<Campaign | null> {
  try {
    const row = await getDb()
      .selectFrom('campaigns')
      .selectAll()
      .where('id', '=', id)
      .where('tenant_id', '=', tenantId)
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (!row) return null;
    return mapRow(row as unknown as Record<string, unknown>);
  } catch {
    // Matches the previous behaviour: any lookup failure resolves to "not found".
    return null;
  }
}

export async function createCampaign(
  tenantId: string,
  userId: string,
  name: string,
  goal: string,
): Promise<Campaign> {
  const row = await getDb()
    .insertInto('campaigns')
    .values({
      tenant_id: tenantId,
      user_id: userId,
      name,
      goal,
      context: json(EMPTY_CONTEXT),
      chat_history: json([]),
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return mapRow(row as unknown as Record<string, unknown>);
}

export async function updateCampaign(
  id: string,
  tenantId: string,
  userId: string,
  updates: Partial<{
    name: string;
    status: CampaignStatus;
    goal: string;
    context: CampaignContext;
    chatHistory: Campaign['chatHistory'];
    summary: string;
    confirmedAt: string;
    outcome: CampaignOutcome | null;
    closeComment: string | null;
    closedAt: string | null;
  }>,
): Promise<Campaign> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.name !== undefined) row.name = updates.name;
  if (updates.status !== undefined) row.status = updates.status;
  if (updates.goal !== undefined) row.goal = updates.goal;
  if (updates.context !== undefined) row.context = json(updates.context);
  if (updates.chatHistory !== undefined) row.chat_history = json(updates.chatHistory);
  if (updates.summary !== undefined) row.summary = updates.summary;
  if (updates.confirmedAt !== undefined) row.confirmed_at = updates.confirmedAt;
  if (updates.outcome !== undefined) row.outcome = updates.outcome;
  if (updates.closeComment !== undefined) row.close_comment = updates.closeComment;
  if (updates.closedAt !== undefined) row.closed_at = updates.closedAt;

  const updated = await getDb()
    .updateTable('campaigns')
    .set(row as Updateable<CampaignTable>)
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .returningAll()
    .executeTakeFirstOrThrow();

  return mapRow(updated as unknown as Record<string, unknown>);
}

export async function deleteCampaign(id: string, tenantId: string, userId: string): Promise<void> {
  // A campaign's research belongs to the campaign lifecycle: drop the standalone
  // research_runs too (campaign_research cascades via FK) so they don't linger in
  // "Recent research" as orphans after the campaign is gone. Scoped by user_id
  // (the campaign is personal) so a teammate can't delete another's research.
  await getDb()
    .deleteFrom('research_runs')
    .where('campaign_id', '=', id)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .execute();

  await getDb()
    .deleteFrom('campaigns')
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .execute();
}

// ─── Campaign Research ──────────────────────────────────────────────────────

function mapResearchRow(row: Record<string, unknown>): CampaignResearchEntry {
  return {
    id: row.id as string,
    campaignId: row.campaign_id as string,
    targetCompany: row.target_company as string,
    prospectUrl: (row.prospect_url as string | null) ?? null,
    overview: (row.overview as string | null) ?? null,
    signals: (row.signals as unknown[]) ?? [],
    isPrimary: row.is_primary as boolean,
    researchRunId: (row.research_run_id as string | null) ?? null,
    createdAt: toIso(row.created_at as Date | string) as string,
  };
}

export async function saveCampaignResearch(
  tenantId: string,
  campaignId: string,
  payload: {
    targetCompany: string;
    prospectUrl: string | null;
    overview: string | null;
    signals: unknown[];
    researchRunId?: string | null;
  },
): Promise<CampaignResearchEntry> {
  const db = getDb();

  // Demote the existing primary, then insert the new one as primary.
  // The partial unique index allows this since we set is_primary=false first.
  await db
    .updateTable('campaign_research')
    .set({ is_primary: false })
    .where('campaign_id', '=', campaignId)
    .where('is_primary', '=', true)
    .execute();

  const row = await db
    .insertInto('campaign_research')
    .values({
      tenant_id: tenantId,
      campaign_id: campaignId,
      target_company: payload.targetCompany,
      prospect_url: payload.prospectUrl,
      overview: payload.overview,
      signals: json(payload.signals),
      is_primary: true,
      research_run_id: payload.researchRunId ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  // Research is the activation signal: a campaign is only a draft until it has research.
  // Lift draft → active here so it covers both the create wizard and later research runs.
  // Also lift any legacy 'confirmed' rows (that status is retired) to 'active'.
  await db
    .updateTable('campaigns')
    .set({ status: 'active', updated_at: new Date() })
    .where('id', '=', campaignId)
    .where('tenant_id', '=', tenantId)
    .where('status', 'in', ['draft', 'confirmed'] as CampaignStatus[])
    .execute();

  return mapResearchRow(row as unknown as Record<string, unknown>);
}

export async function listCampaignResearch(
  campaignId: string,
  tenantId: string,
): Promise<CampaignResearchEntry[]> {
  const rows = await getDb()
    .selectFrom('campaign_research')
    .selectAll()
    .where('campaign_id', '=', campaignId)
    .where('tenant_id', '=', tenantId)
    .orderBy('is_primary', 'desc')
    .orderBy('created_at', 'desc')
    .execute();

  return rows.map((r) => mapResearchRow(r as unknown as Record<string, unknown>));
}

/**
 * Delete a superseded (non-primary) campaign research entry. The primary entry is
 * tied to the campaign lifecycle and can only be removed by deleting the campaign,
 * so attempting to delete it is rejected.
 */
export async function deleteCampaignResearch(
  entryId: string,
  campaignId: string,
  tenantId: string,
): Promise<void> {
  const db = getDb();

  const entry = await db
    .selectFrom('campaign_research')
    .select(['id', 'is_primary'])
    .where('id', '=', entryId)
    .where('campaign_id', '=', campaignId)
    .where('tenant_id', '=', tenantId)
    .executeTakeFirst();

  if (!entry) throw createAppError('NOT_FOUND', 'Research entry not found', 404);
  if (entry.is_primary) {
    throw createAppError('VALIDATION', 'The primary research cannot be deleted on its own', 400);
  }

  await db
    .deleteFrom('campaign_research')
    .where('id', '=', entryId)
    .where('campaign_id', '=', campaignId)
    .where('tenant_id', '=', tenantId)
    .execute();
}

// ─── Campaign Emails ────────────────────────────────────────────────────────

function mapEmailRow(row: Record<string, unknown>): CampaignEmail {
  return {
    id: row.id as string,
    campaignId: row.campaign_id as string,
    prospectName: (row.prospect_name as string | null) ?? null,
    prospectTitle: (row.prospect_title as string | null) ?? null,
    prospectCompany: (row.prospect_company as string | null) ?? null,
    framework: (row.framework as string | null) ?? null,
    content: row.content as string,
    createdAt: toIso(row.created_at as Date | string) as string,
  };
}

export async function saveCampaignEmail(
  tenantId: string,
  campaignId: string,
  payload: {
    prospectName: string | null;
    prospectTitle: string | null;
    prospectCompany: string | null;
    framework: string | null;
    content: string;
  },
): Promise<CampaignEmail> {
  const row = await getDb()
    .insertInto('campaign_emails')
    .values({
      tenant_id: tenantId,
      campaign_id: campaignId,
      prospect_name: payload.prospectName,
      prospect_title: payload.prospectTitle,
      prospect_company: payload.prospectCompany,
      framework: payload.framework,
      content: payload.content,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return mapEmailRow(row as unknown as Record<string, unknown>);
}

export async function listCampaignEmails(
  campaignId: string,
  tenantId: string,
): Promise<CampaignEmail[]> {
  const rows = await getDb()
    .selectFrom('campaign_emails')
    .selectAll()
    .where('campaign_id', '=', campaignId)
    .where('tenant_id', '=', tenantId)
    .orderBy('created_at', 'desc')
    .execute();

  return rows.map((r) => mapEmailRow(r as unknown as Record<string, unknown>));
}

// ─── Campaign Reports (calls made within the campaign) ──────────────────────

export async function listCampaignReports(
  campaignId: string,
  tenantId: string,
  options: { page?: number; limit?: number } = {},
): Promise<{ data: unknown[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
  const offset = (page - 1) * limit;

  const db = getDb();

  const [rows, totalRow] = await Promise.all([
    db
      .selectFrom('call_reports')
      // Replaces PostgREST's `campaign:campaigns(id, name)` embedding.
      .leftJoin('campaigns', 'campaigns.id', 'call_reports.campaign_id')
      .selectAll('call_reports')
      .select(['campaigns.id as joined_campaign_id', 'campaigns.name as joined_campaign_name'])
      .where('call_reports.tenant_id', '=', tenantId)
      .where('call_reports.campaign_id', '=', campaignId)
      .orderBy('call_reports.created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute(),
    db
      .selectFrom('call_reports')
      .select((eb) => eb.fn.countAll().as('count'))
      .where('tenant_id', '=', tenantId)
      .where('campaign_id', '=', campaignId)
      .executeTakeFirstOrThrow(),
  ]);

  const mapped = rows.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    userId: r.user_id,
    campaignId: r.campaign_id ?? null,
    campaign: r.joined_campaign_id
      ? { id: r.joined_campaign_id, name: r.joined_campaign_name as string }
      : null,
    callType: r.call_type,
    language: r.language,
    transcript: r.transcript,
    // warmth_final is numeric — pg hands it back as a string.
    warmthFinal: Number(r.warmth_final),
    grade: r.grade ?? null,
    report: r.report,
    createdAt: toIso(r.created_at) as string,
  }));

  return { data: mapped, total: Number(totalRow.count), page, limit };
}
