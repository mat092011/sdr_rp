import { supabaseAdmin } from '../lib/supabase.js';
import type { CampaignStatus } from '../types/index.js';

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
}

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
  researchData: unknown | null;
  researchTriggeredAt: string | null;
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
};

function mapRow(row: Record<string, unknown>): Campaign {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    userId: row.user_id as string,
    name: row.name as string,
    status: row.status as CampaignStatus,
    goal: (row.goal as string | null) ?? null,
    context: (row.context as CampaignContext) ?? EMPTY_CONTEXT,
    chatHistory: (row.chat_history as Campaign['chatHistory']) ?? [],
    summary: (row.summary as string | null) ?? null,
    confirmedAt: (row.confirmed_at as string | null) ?? null,
    researchData: row.research_data ?? null,
    researchTriggeredAt: (row.research_triggered_at as string | null) ?? null,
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

export async function getCampaign(id: string, tenantId: string): Promise<Campaign | null> {
  const { data, error } = await supabaseAdmin
    .from('campaigns')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', tenantId)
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
  updates: Partial<{
    name: string;
    status: CampaignStatus;
    goal: string;
    context: CampaignContext;
    chatHistory: Campaign['chatHistory'];
    summary: string;
    confirmedAt: string;
    researchData: unknown;
    researchTriggeredAt: string;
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
  if (updates.researchData !== undefined) row.research_data = updates.researchData;
  if (updates.researchTriggeredAt !== undefined) row.research_triggered_at = updates.researchTriggeredAt;

  const { data, error } = await supabaseAdmin
    .from('campaigns')
    .update(row)
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .select('*')
    .single();

  if (error) throw error;
  return mapRow(data as Record<string, unknown>);
}

export async function deleteCampaign(id: string, tenantId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('campaigns')
    .delete()
    .eq('id', id)
    .eq('tenant_id', tenantId);

  if (error) throw error;
}
