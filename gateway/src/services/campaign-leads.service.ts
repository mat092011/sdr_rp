import { getDb, json } from '../lib/db.js';
import type { ApolloLeadCandidate, CampaignLead } from '../types/index.js';
import type { JsonObject } from '../types/db.js';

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
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : (row.created_at as string),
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
    raw: json<JsonObject>(l),
  }));

  const inserted = await getDb()
    .insertInto('campaign_leads')
    .values(rows)
    // campaign_leads_campaign_person_uniq is a PARTIAL index
    // (WHERE apollo_person_id IS NOT NULL), so the predicate must be repeated
    // here for Postgres to infer it. Only genuinely new rows come back, which
    // matches the previous ignoreDuplicates behaviour.
    .onConflict((oc) =>
      oc.columns(['campaign_id', 'apollo_person_id']).where('apollo_person_id', 'is not', null).doNothing(),
    )
    .returningAll()
    .execute();

  return inserted.map((r) => mapRow(r as unknown as Record<string, unknown>));
}

export async function listLeads(tenantId: string, campaignId: string): Promise<CampaignLead[]> {
  const rows = await getDb()
    .selectFrom('campaign_leads')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('campaign_id', '=', campaignId)
    .orderBy('created_at', 'desc')
    .execute();

  return rows.map((r) => mapRow(r as unknown as Record<string, unknown>));
}

/** Link a lead to the research run produced for it. Best-effort. */
export async function setLeadResearchRun(
  tenantId: string,
  leadId: string,
  researchRunId: string,
): Promise<void> {
  await getDb()
    .updateTable('campaign_leads')
    .set({ research_run_id: researchRunId })
    .where('tenant_id', '=', tenantId)
    .where('id', '=', leadId)
    .execute();
}
