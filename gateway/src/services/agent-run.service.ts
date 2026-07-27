// Builds the executor's injected dependencies for an agent, in one place so the
// authenticated /agents/:id/run route and the background scheduler wire the loop
// identically. Runs with server-side (service-role) access; callers pass the
// resolved TenantContext + the acting user (agent owner for the scheduler).

import { supabaseAdmin } from '../lib/supabase.js';
import { getSendingProvider } from './sending/index.js';
import { generateSequence } from './step-content.service.js';
import { getRecentResearchForCompany } from './research.service.js';
import { generateResearch } from './research-generate.service.js';
import { getMailboxForAgent } from './mailbox.service.js';
import { getCampaign } from './campaign.service.js';
import { logger } from '../lib/logger.js';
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
    // Single-run research: reuse a recent run for the company if one exists,
    // else generate fresh (web-grounded, SSRF-verified) and persist it. Grounded
    // in the agent's campaign context so signals are relevant to what's sold.
    runResearch: async (state) => {
      const lead = await loadLead(state.leadId, tenantId);
      if (!lead?.company) return null;
      const recent = await getRecentResearchForCompany(tenantId, userId, lead.company, agentId, RESEARCH_REUSE_DAYS);
      if (recent) return recent.id;
      try {
        const campaign = await getCampaign(agentId, tenantId, userId);
        const out = await generateResearch({
          tenantId,
          userId,
          company: lead.company,
          prospectName: lead.full_name,
          campaignId: agentId,
          campaignCtx: campaign?.context ?? null,
        });
        return out?.runId ?? null;
      } catch (err) {
        logger.error({ err, agentId, company: lead.company }, 'executor fresh research failed');
        return null;
      }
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
