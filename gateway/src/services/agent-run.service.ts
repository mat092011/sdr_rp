// Builds the executor's injected dependencies for an agent, in one place so the
// authenticated /agents/:id/run route and the background scheduler wire the loop
// identically. Runs with server-side (service-role) access; callers pass the
// resolved TenantContext + the acting user (agent owner for the scheduler).

import { supabaseAdmin } from '../lib/supabase.js';
import { getSendingProvider } from './sending/index.js';
import { generateSequence } from './step-content.service.js';
import { getRecentResearchForCompany } from './research.service.js';
import { getMailboxForAgent } from './mailbox.service.js';
import type { ExecutorDeps } from './sequence-executor.service.js';
import type { SequenceEmail, TenantContext } from '../types/index.js';

const RESEARCH_REUSE_DAYS = 30;

interface LeadRow {
  full_name: string | null;
  title: string | null;
  company: string | null;
  email: string | null;
}

async function loadLead(leadId: string, tenantId: string): Promise<LeadRow | null> {
  const { data } = await supabaseAdmin
    .from('campaign_leads')
    .select('full_name, title, company, email')
    .eq('id', leadId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  return (data as LeadRow | null) ?? null;
}

export function buildExecutorDeps(tenant: TenantContext, userId: string, agentId: string): ExecutorDeps {
  const tenantId = tenant.id;
  return {
    provider: getSendingProvider(),
    // Reuse recent research (fresh generation is wired when the research route
    // logic is extracted — see plan increment 4a).
    runResearch: async (state) => {
      const lead = await loadLead(state.leadId, tenantId);
      if (!lead?.company) return null;
      const recent = await getRecentResearchForCompany(tenantId, userId, lead.company, null, RESEARCH_REUSE_DAYS);
      return recent?.id ?? null;
    },
    generateEmails: async (state): Promise<SequenceEmail[]> => {
      const lead = await loadLead(state.leadId, tenantId);
      if (!lead) return [];
      const res = await generateSequence(tenant, {
        prospectName: lead.full_name ?? 'there',
        prospectTitle: lead.title ?? 'Decision maker',
        prospectCompany: lead.company ?? 'the company',
      });
      return res.sequence;
    },
    resolveRecipient: async (state) => {
      const lead = await loadLead(state.leadId, tenantId);
      return lead?.email ?? null;
    },
    resolveMailbox: () => getMailboxForAgent(agentId, tenantId),
  };
}
