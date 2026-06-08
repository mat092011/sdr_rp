import { supabaseAdmin } from '../lib/supabase.js';
import type { ApolloLeadCandidate, CampaignLead } from '../types/index.js';

function mapRow(row: Record<string, unknown>): CampaignLead {
  return {
    id: row.id as string,
    campaignId: row.campaign_id as string,
    apolloPersonId: (row.apollo_person_id as string | null) ?? null,
    fullName: (row.full_name as string | null) ?? null,
    title: (row.title as string | null) ?? null,
    company: (row.company as string | null) ?? null,
    companyDomain: (row.company_domain as string | null) ?? null,
    linkedinUrl: (row.linkedin_url as string | null) ?? null,
    location: (row.location as string | null) ?? null,
    researchRunId: (row.research_run_id as string | null) ?? null,
    createdAt: row.created_at as string,
  };
}

/**
 * Import Apollo lead candidates into a campaign. Re-importing the same Apollo
 * person into the same campaign is deduped via the partial unique index.
 */
export async function importLeads(
  tenantId: string,
  campaignId: string,
  leads: ApolloLeadCandidate[],
): Promise<CampaignLead[]> {
  if (leads.length === 0) return [];

  const rows = leads.map((l) => ({
    tenant_id: tenantId,
    campaign_id: campaignId,
    apollo_person_id: l.apolloPersonId,
    full_name: l.fullName,
    title: l.title,
    company: l.company,
    company_domain: l.companyDomain,
    linkedin_url: l.linkedinUrl,
    location: l.location,
    raw: l,
  }));

  const { data, error } = await supabaseAdmin
    .from('campaign_leads')
    .upsert(rows, { onConflict: 'campaign_id,apollo_person_id', ignoreDuplicates: true })
    .select('*');

  if (error) throw error;
  return (data ?? []).map((r) => mapRow(r as Record<string, unknown>));
}

export async function listLeads(tenantId: string, campaignId: string): Promise<CampaignLead[]> {
  const { data, error } = await supabaseAdmin
    .from('campaign_leads')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('campaign_id', campaignId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []).map((r) => mapRow(r as Record<string, unknown>));
}

/** Link a lead to the research run produced for it. Best-effort. */
export async function setLeadResearchRun(
  tenantId: string,
  leadId: string,
  researchRunId: string,
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('campaign_leads')
    .update({ research_run_id: researchRunId })
    .eq('tenant_id', tenantId)
    .eq('id', leadId);

  if (error) throw error;
}
