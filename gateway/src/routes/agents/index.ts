import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import { getCampaign } from '../../services/campaign.service.js';
import {
  getAgentConfig,
  updateAgentConfig,
  replaceSteps,
  computeAgentStats,
} from '../../services/agent.service.js';
import { getSteps, startLeadInSequence } from '../../services/sequence-engine.service.js';
import { computeLeadKey } from '../../services/lead-ledger.service.js';
import {
  runDueLeads,
  resumeAfterApproval,
  type ExecutorAgent,
  type ExecutorDeps,
} from '../../services/sequence-executor.service.js';
import { switchToAuto, switchToApprovalRequired, evaluateGraduation } from '../../services/autonomy.service.js';
import { listActivity } from '../../services/activity-log.service.js';
import { getSendingProvider } from '../../services/sending/index.js';
import { generateSequence } from '../../services/step-content.service.js';
import { getRecentResearchForCompany } from '../../services/research.service.js';
import { getMailboxForAgent } from '../../services/mailbox.service.js';
import { supabaseAdmin } from '../../lib/supabase.js';
import type { LeadSequenceState, SequenceEmail } from '../../types/index.js';

const boundaryRule = z.object({ topic: z.string().min(1), detail: z.string().optional() });
const configPatchSchema = z.object({
  canDo: z.array(boundaryRule).optional(),
  cannotDo: z.array(boundaryRule).optional(),
  graduationCriteria: z
    .object({
      minSendCount: z.number().int().min(0).optional(),
      minPositiveReplyRate: z.number().min(0).max(1).optional(),
      minDaysActive: z.number().int().min(0).optional(),
    })
    .optional(),
  segmentType: z.string().nullable().optional(),
  segmentSize: z.number().int().min(100).max(500).nullable().optional(),
});

const stepsSchema = z.object({
  steps: z
    .array(
      z.object({
        stepOrder: z.number().int().min(0),
        stepType: z.enum(['research', 'email', 'call', 'wait', 'branch']),
        config: z.record(z.unknown()).optional(),
      }),
    )
    .max(50),
});

const autonomySchema = z.object({ mode: z.enum(['auto', 'approval_required']) });
const activityQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(500).default(100) });

const RESEARCH_REUSE_DAYS = 30;

// Authorize agent access via campaign ownership; throws 404 when not the
// caller's. Returns nothing — the guard is the throw.
async function assertAgent(id: string, tenantId: string, userId: string): Promise<void> {
  const campaign = await getCampaign(id, tenantId, userId);
  if (!campaign) throw createAppError('NOT_FOUND', 'Agent not found', 404);
}

export async function agentRoutes(fastify: FastifyInstance) {
  // ── Config ──────────────────────────────────────────────────────────────
  fastify.get('/agents/:id/config', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const cfg = await getAgentConfig(id, request.tenant.id);
    if (!cfg) throw createAppError('NOT_FOUND', 'Agent not found', 404);
    return reply.send(cfg);
  });

  fastify.patch('/agents/:id/config', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const patch = configPatchSchema.parse(request.body);
    const cfg = await updateAgentConfig(id, request.tenant.id, patch);
    return reply.send(cfg);
  });

  // ── Sequence steps ────────────────────────────────────────────────────────
  fastify.get('/agents/:id/steps', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    return reply.send(await getSteps(request.tenant.id, id));
  });

  fastify.put('/agents/:id/steps', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const { steps } = stepsSchema.parse(request.body);
    return reply.send(await replaceSteps(id, request.tenant.id, steps));
  });

  // ── Enroll a lead ─────────────────────────────────────────────────────────
  fastify.post('/agents/:id/leads/:leadId/start', async (request, reply) => {
    const { id, leadId } = request.params as { id: string; leadId: string };
    await assertAgent(id, request.tenant.id, request.user.id);

    const lead = await loadLead(leadId, request.tenant.id);
    if (!lead) throw createAppError('NOT_FOUND', 'Lead not found', 404);

    const state = await startLeadInSequence({
      tenantId: request.tenant.id,
      agentId: id,
      leadId,
      leadKey: leadKeyFor(lead),
    });
    if (!state) {
      // Locked by another agent or in cooldown — the collision guardrail.
      return reply.status(409).send({
        error: { code: 'LEAD_LOCKED', message: 'Lead is active in another sequence or in cooldown' },
      });
    }
    return reply.status(201).send(state);
  });

  // ── Autonomy switch (graduation-gated to auto; never silent) ────────────────
  fastify.post('/agents/:id/autonomy', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const { mode } = autonomySchema.parse(request.body);

    if (mode === 'approval_required') {
      await switchToApprovalRequired({ tenantId: request.tenant.id, agentId: id, userId: request.user.id });
      return reply.send({ sendAutonomy: 'approval_required' });
    }

    const cfg = await getAgentConfig(id, request.tenant.id);
    if (!cfg) throw createAppError('NOT_FOUND', 'Agent not found', 404);
    const stats = await computeAgentStats(id, request.tenant.id);
    // switchToAuto re-checks eligibility and throws 403 when not met.
    const evaluation = await switchToAuto({
      tenantId: request.tenant.id,
      agentId: id,
      userId: request.user.id,
      criteria: cfg.graduationCriteria,
      stats,
    });
    return reply.send({ sendAutonomy: 'auto', evaluation });
  });

  // Graduation status without switching (drives the "eligible" badge).
  fastify.get('/agents/:id/graduation', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const cfg = await getAgentConfig(id, request.tenant.id);
    if (!cfg) throw createAppError('NOT_FOUND', 'Agent not found', 404);
    const stats = await computeAgentStats(id, request.tenant.id);
    return reply.send({ stats, ...evaluateGraduation(cfg.graduationCriteria, stats) });
  });

  // ── Activity feed ───────────────────────────────────────────────────────
  fastify.get('/agents/:id/activity', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const { limit } = activityQuerySchema.parse(request.query);
    return reply.send(await listActivity(request.tenant.id, { agentId: id, limit }));
  });

  // ── Approval queue ────────────────────────────────────────────────────────
  fastify.get('/agents/:id/approvals', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const { data, error } = await supabaseAdmin
      .from('outbound_messages')
      .select('*')
      .eq('tenant_id', request.tenant.id)
      .eq('agent_id', id)
      .eq('status', 'pending_review')
      .order('created_at', { ascending: false });
    if (error) throw createAppError('APPROVALS_READ_FAILED', 'Could not load approvals', 500);
    return reply.send(data ?? []);
  });

  fastify.post('/agents/:id/approvals/:messageId/approve', async (request, reply) => {
    const { id, messageId } = request.params as { id: string; messageId: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const msg = await loadPendingMessage(messageId, id, request.tenant.id);

    const provider = getSendingProvider();
    const result = await provider.send({
      tenantId: request.tenant.id,
      agentId: id,
      leadId: msg.lead_id,
      leadKey: msg.lead_key,
      toEmail: '',
      subject: msg.subject ?? '',
      body: msg.body,
    });

    await supabaseAdmin
      .from('outbound_messages')
      .update({
        status: result.status === 'sent' ? 'sent' : 'failed',
        provider: provider.name,
        provider_message_id: result.providerMessageId,
        error: result.error ?? null,
        sent_at: result.status === 'sent' ? new Date().toISOString() : null,
      })
      .eq('id', messageId)
      .eq('tenant_id', request.tenant.id);

    // Resume the lead past the held email step.
    const state = await loadLeadState(id, msg.lead_id, request.tenant.id);
    if (state && state.status === 'paused_approval') {
      const steps = await getSteps(request.tenant.id, id);
      await resumeAfterApproval(state, steps);
    }
    return reply.send({ status: result.status });
  });

  fastify.post('/agents/:id/approvals/:messageId/reject', async (request, reply) => {
    const { id, messageId } = request.params as { id: string; messageId: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const msg = await loadPendingMessage(messageId, id, request.tenant.id);
    await supabaseAdmin.from('outbound_messages').update({ status: 'suppressed' }).eq('id', messageId).eq('tenant_id', request.tenant.id);
    // Advance the lead so the sequence continues past the rejected email.
    const state = await loadLeadState(id, msg.lead_id, request.tenant.id);
    if (state && state.status === 'paused_approval') {
      const steps = await getSteps(request.tenant.id, id);
      await resumeAfterApproval(state, steps);
    }
    return reply.send({ status: 'suppressed' });
  });

  // ── Manual scheduler tick (drives the loop; a cron calls this later) ────────
  fastify.post('/agents/:id/run', async (request, reply) => {
    const { id } = request.params as { id: string };
    await assertAgent(id, request.tenant.id, request.user.id);
    const cfg = await getAgentConfig(id, request.tenant.id);
    if (!cfg) throw createAppError('NOT_FOUND', 'Agent not found', 404);

    const agent: ExecutorAgent = {
      id,
      tenantId: request.tenant.id,
      sendAutonomy: cfg.sendAutonomy,
      cannotDo: cfg.cannotDo,
    };
    const steps = await getSteps(request.tenant.id, id);
    const tenant = request.tenant;

    const deps: ExecutorDeps = {
      provider: getSendingProvider(),
      // Reuse recent research; fresh generation is wired when the research route
      // logic is extracted (documented seam) — reuse keeps the loop cheap.
      runResearch: async (state) => {
        const lead = await loadLead(state.leadId, request.tenant.id);
        if (!lead?.company) return null;
        const recent = await getRecentResearchForCompany(
          request.tenant.id,
          request.user.id,
          lead.company,
          null,
          RESEARCH_REUSE_DAYS,
        );
        return recent?.id ?? null;
      },
      generateEmails: async (state): Promise<SequenceEmail[]> => {
        const lead = await loadLead(state.leadId, request.tenant.id);
        if (!lead) return [];
        const res = await generateSequence(tenant, {
          prospectName: lead.full_name ?? 'there',
          prospectTitle: lead.title ?? 'Decision maker',
          prospectCompany: lead.company ?? 'the company',
        });
        return res.sequence;
      },
      // Recipient address from the lead's email (Apollo reveal / manual). Null
      // when unknown — the mock ignores it; a real SMTP send needs it.
      resolveRecipient: async (state) => {
        const lead = await loadLead(state.leadId, request.tenant.id);
        return lead?.email ?? null;
      },
      // The agent owner's connected mailbox (per-user SMTP/IMAP send).
      resolveMailbox: () => getMailboxForAgent(id, request.tenant.id),
    };

    const agentsById = new Map([[id, agent]]);
    const stepsByAgent = new Map([[id, steps]]);
    const executed = await runDueLeads(request.tenant.id, agentsById, stepsByAgent, deps);
    return reply.send({ executed });
  });
}

// ── Local helpers ───────────────────────────────────────────────────────────

interface LeadRow {
  id: string;
  apollo_person_id: string | null;
  full_name: string | null;
  title: string | null;
  company: string | null;
  linkedin_url: string | null;
  email: string | null;
}

async function loadLead(leadId: string, tenantId: string): Promise<LeadRow | null> {
  const { data } = await supabaseAdmin
    .from('campaign_leads')
    .select('id, apollo_person_id, full_name, title, company, linkedin_url, email')
    .eq('id', leadId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  return (data as LeadRow | null) ?? null;
}

// Single source of truth for the lock key — delegates to the service so the
// route and the ledger can never drift.
function leadKeyFor(lead: LeadRow): string {
  return computeLeadKey({
    apolloPersonId: lead.apollo_person_id,
    email: lead.email,
    linkedinUrl: lead.linkedin_url,
    fullName: lead.full_name,
    company: lead.company,
  });
}

interface PendingMessage {
  id: string;
  lead_id: string;
  lead_key: string | null;
  subject: string | null;
  body: string;
}

async function loadPendingMessage(messageId: string, agentId: string, tenantId: string): Promise<PendingMessage> {
  const { data } = await supabaseAdmin
    .from('outbound_messages')
    .select('id, lead_id, lead_key, subject, body, status')
    .eq('id', messageId)
    .eq('agent_id', agentId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  const row = data as (PendingMessage & { status: string }) | null;
  if (!row) throw createAppError('NOT_FOUND', 'Message not found', 404);
  if (row.status !== 'pending_review') throw createAppError('ALREADY_HANDLED', 'Message is not pending review', 409);
  return row;
}

async function loadLeadState(agentId: string, leadId: string, tenantId: string): Promise<LeadSequenceState | null> {
  const { data } = await supabaseAdmin
    .from('lead_sequence_state')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('agent_id', agentId)
    .eq('lead_id', leadId)
    .maybeSingle();
  if (!data) return null;
  const row = data as Record<string, unknown>;
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    agentId: row.agent_id as string,
    leadId: row.lead_id as string,
    leadKey: row.lead_key as string,
    currentStepOrder: (row.current_step_order as number | null) ?? null,
    status: row.status as LeadSequenceState['status'],
    nextRunAt: (row.next_run_at as string | null) ?? null,
    pauseReason: (row.pause_reason as string | null) ?? null,
    lastResearchRunId: (row.last_research_run_id as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}
