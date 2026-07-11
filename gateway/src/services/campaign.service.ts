import { supabaseAdmin } from '../lib/supabase.js';
import { createAppError } from '../types/index.js';
import type { CampaignEmail, CampaignResearchEntry, CampaignStatus } from '../types/index.js';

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
    confirmedAt: (row.confirmed_at as string | null) ?? null,
    outcome: (row.outcome as CampaignOutcome | null) ?? null,
    closeComment: (row.close_comment as string | null) ?? null,
    closedAt: (row.closed_at as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export async function listCampaigns(tenantId: string, userId: string): Promise<Campaign[]> {
  const { data, error } = await supabaseAdmin
    .from('campaigns')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return (data ?? []).map((r) => mapRow(r as Record<string, unknown>));
}

export async function getCampaign(
  id: string,
  tenantId: string,
  userId: string,
): Promise<Campaign | null> {
  const { data, error } = await supabaseAdmin
    .from('campaigns')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .single();

  if (error || !data) return null;
  return mapRow(data as Record<string, unknown>);
}

export async function createCampaign(
  tenantId: string,
  userId: string,
  name: string,
  goal: string,
): Promise<Campaign> {
  const { data, error } = await supabaseAdmin
    .from('campaigns')
    .insert({
      tenant_id: tenantId,
      user_id: userId,
      name,
      goal,
      context: EMPTY_CONTEXT,
      chat_history: [],
    })
    .select('*')
    .single();

  if (error) throw error;
  return mapRow(data as Record<string, unknown>);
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
  if (updates.context !== undefined) row.context = updates.context;
  if (updates.chatHistory !== undefined) row.chat_history = updates.chatHistory;
  if (updates.summary !== undefined) row.summary = updates.summary;
  if (updates.confirmedAt !== undefined) row.confirmed_at = updates.confirmedAt;
  if (updates.outcome !== undefined) row.outcome = updates.outcome;
  if (updates.closeComment !== undefined) row.close_comment = updates.closeComment;
  if (updates.closedAt !== undefined) row.closed_at = updates.closedAt;

  const { data, error } = await supabaseAdmin
    .from('campaigns')
    .update(row)
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return mapRow(data as Record<string, unknown>);
}

export async function deleteCampaign(id: string, tenantId: string, userId: string): Promise<void> {
  // A campaign's research belongs to the campaign lifecycle: drop the standalone
  // research_runs too (campaign_research cascades via FK) so they don't linger in
  // "Recent research" as orphans after the campaign is gone. Scoped by user_id
  // (the campaign is personal) so a teammate can't delete another's research.
  await supabaseAdmin
    .from('research_runs')
    .delete()
    .eq('campaign_id', id)
    .eq('tenant_id', tenantId)
    .eq('user_id', userId);

  const { error } = await supabaseAdmin
    .from('campaigns')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('user_id', userId);

  if (error) throw error;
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
    createdAt: row.created_at as string,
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
  // Demote the existing primary, then insert the new one as primary.
  // The partial unique index allows this since we set is_primary=false first.
  await supabaseAdmin
    .from('campaign_research')
    .update({ is_primary: false })
    .eq('campaign_id', campaignId)
    .eq('is_primary', true);

  const { data, error } = await supabaseAdmin
    .from('campaign_research')
    .insert({
      tenant_id: tenantId,
      campaign_id: campaignId,
      target_company: payload.targetCompany,
      prospect_url: payload.prospectUrl,
      overview: payload.overview,
      signals: payload.signals,
      is_primary: true,
      research_run_id: payload.researchRunId ?? null,
    })
    .select('*')
    .single();

  if (error) throw error;

  // Research is the activation signal: a campaign is only a draft until it has research.
  // Lift draft → active here so it covers both the create wizard and later research runs.
  // Also lift any legacy 'confirmed' rows (that status is retired) to 'active'.
  await supabaseAdmin
    .from('campaigns')
    .update({ status: 'active', updated_at: new Date().toISOString() })
    .eq('id', campaignId)
    .eq('tenant_id', tenantId)
    .in('status', ['draft', 'confirmed']);

  return mapResearchRow(data as Record<string, unknown>);
}

export async function listCampaignResearch(
  campaignId: string,
  tenantId: string,
): Promise<CampaignResearchEntry[]> {
  const { data, error } = await supabaseAdmin
    .from('campaign_research')
    .select('*')
    .eq('campaign_id', campaignId)
    .eq('tenant_id', tenantId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []).map((r) => mapResearchRow(r as Record<string, unknown>));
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
  const { data: entry, error: fetchError } = await supabaseAdmin
    .from('campaign_research')
    .select('id, is_primary')
    .eq('id', entryId)
    .eq('campaign_id', campaignId)
    .eq('tenant_id', tenantId)
    .single();

  if (fetchError || !entry) throw createAppError('NOT_FOUND', 'Research entry not found', 404);
  if ((entry as { is_primary: boolean }).is_primary) {
    throw createAppError('VALIDATION', 'The primary research cannot be deleted on its own', 400);
  }

  const { error } = await supabaseAdmin
    .from('campaign_research')
    .delete()
    .eq('id', entryId)
    .eq('campaign_id', campaignId)
    .eq('tenant_id', tenantId);

  if (error) throw error;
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
    createdAt: row.created_at as string,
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
  const { data, error } = await supabaseAdmin
    .from('campaign_emails')
    .insert({
      tenant_id: tenantId,
      campaign_id: campaignId,
      prospect_name: payload.prospectName,
      prospect_title: payload.prospectTitle,
      prospect_company: payload.prospectCompany,
      framework: payload.framework,
      content: payload.content,
    })
    .select('*')
    .single();

  if (error) throw error;
  return mapEmailRow(data as Record<string, unknown>);
}

export async function listCampaignEmails(
  campaignId: string,
  tenantId: string,
): Promise<CampaignEmail[]> {
  const { data, error } = await supabaseAdmin
    .from('campaign_emails')
    .select('*')
    .eq('campaign_id', campaignId)
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []).map((r) => mapEmailRow(r as Record<string, unknown>));
}

// ─── Campaign Reports (calls made within the campaign) ──────────────────────

export async function listCampaignReports(
  campaignId: string,
  tenantId: string,
  options: { page?: number; limit?: number } = {},
): Promise<{ data: unknown[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const { data, error, count } = await supabaseAdmin
    .from('call_reports')
    .select('*, campaign:campaigns(id, name)', { count: 'exact' })
    .eq('tenant_id', tenantId)
    .eq('campaign_id', campaignId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw error;

  const mapped = (data ?? []).map((r: Record<string, unknown>) => ({
    id: r.id as string,
    tenantId: r.tenant_id as string,
    userId: r.user_id as string,
    campaignId: (r.campaign_id as string | null) ?? null,
    campaign: (r.campaign as { id: string; name: string } | null) ?? null,
    callType: r.call_type as string,
    language: r.language as string,
    transcript: r.transcript,
    warmthFinal: r.warmth_final as number,
    grade: (r.grade as string | null) ?? null,
    report: r.report,
    createdAt: r.created_at as string,
  }));

  return { data: mapped, total: count ?? 0, page, limit };
}
