// Agent Creator — Phase 1d: sequence executor.
//
// Ties 1a–1c into a runnable loop. A scheduler (wired at the route/cron layer)
// calls runDueLeads(); this module decides what each due lead's current step
// should do and performs it, composing the sequence engine (transitions), the
// cannotDo pre-send gate, send autonomy, the sending provider, and QA sampling.
//
// Heavy content generation (fresh research, the 5-email set) is INJECTED via
// ExecutorDeps so this stays composable and unit-testable; the defaults are
// wired to the real services during route wiring. The pure decision helpers
// (planStepExecution, isDue, selectEmail) carry the loop's logic and are tested
// directly.

import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { logActivity } from './activity-log.service.js';
import { evaluatePreSend } from './pre-send-gate.service.js';
import { shouldSample, recordSample } from './qa-sampling.service.js';
import { getSendingProvider } from './sending/index.js';
import {
  advanceLead,
  completeResearchStep,
  resolveNextStep,
  evaluateBranch,
  exitLead,
} from './sequence-engine.service.js';
import { isSuppressed, buildUnsubToken, unsubscribeUrl, appendComplianceFooter } from './compliance.service.js';
import type {
  EngagementSignal,
  LeadSequenceState,
  MailboxCredentials,
  PreSendDecision,
  SendingProvider,
  SequenceEmail,
  SequenceStep,
} from '../types/index.js';

// ── Pure decision logic (unit-tested) ─────────────────────────────────────

export type StepAction =
  | { kind: 'run_research' }
  | { kind: 'draft_pending_review'; reason: string; matchedTopics: string[] }
  | { kind: 'send' }
  | { kind: 'advance_wait' }
  | { kind: 'await_call' }
  | { kind: 'evaluate_branch' }
  | { kind: 'complete' };

/**
 * Decide the action for the step a lead is sitting on. For email steps the
 * caller supplies the pre-send gate decision (computed from the drafted
 * content). Pure.
 *
 * Email routing: a cannotDo gate hit forces review REGARDLESS of autonomy;
 * otherwise approval_required holds for review and auto sends.
 */
export function planStepExecution(
  step: SequenceStep | null,
  sendAutonomy: string,
  gate?: PreSendDecision,
): StepAction {
  if (!step) return { kind: 'complete' };
  switch (step.stepType) {
    case 'research':
      return { kind: 'run_research' };
    case 'wait':
      return { kind: 'advance_wait' };
    case 'call':
      return { kind: 'await_call' }; // human-required — never auto-advanced
    case 'branch':
      return { kind: 'evaluate_branch' };
    case 'email': {
      if (gate?.mustReview) {
        return { kind: 'draft_pending_review', reason: `cannot_do:${gate.matchedTopics.join(',')}`, matchedTopics: gate.matchedTopics };
      }
      if (sendAutonomy === 'approval_required') {
        return { kind: 'draft_pending_review', reason: 'autonomy:approval_required', matchedTopics: [] };
      }
      return { kind: 'send' };
    }
    default:
      return { kind: 'complete' };
  }
}

/** Is a lead ready for the executor to act on, at `now`? Pure. */
export function isDue(state: LeadSequenceState, now: Date): boolean {
  switch (state.status) {
    case 'active':
    case 'blocked_research':
      return true;
    case 'waiting':
      return state.nextRunAt !== null && new Date(state.nextRunAt).getTime() <= now.getTime();
    default:
      return false; // paused_reply, paused_approval, completed, exited
  }
}

/** Pick the email for an Email step from the generated set. Pure. */
export function selectEmail(emails: SequenceEmail[], step: SequenceStep): SequenceEmail | null {
  const n = Number((step.config as { emailNumber?: number }).emailNumber ?? 1);
  return emails.find((e) => e.email === n) ?? null;
}

// ── Orchestration (DB) ────────────────────────────────────────────────────

export interface ExecutorAgent {
  id: string;
  tenantId: string;
  sendAutonomy: string;
  cannotDo: unknown;
  // Sender's postal address for the CAN-SPAM footer (from tenant settings).
  mailingAddress?: string | null;
}

export interface ExecutorDeps {
  provider?: SendingProvider;
  // Fresh research for a blocked lead → research_run id (or null to skip).
  runResearch: (state: LeadSequenceState, step: SequenceStep) => Promise<string | null>;
  // The grounded 5-email set for a lead (generated once per lead).
  generateEmails: (state: LeadSequenceState) => Promise<SequenceEmail[]>;
  // Recipient address for a lead (vendor needs it; gateway keeps it out of the JWT path).
  resolveRecipient: (state: LeadSequenceState) => Promise<string | null>;
  // The mailbox to send from (per-user SMTP/IMAP providers). null = none connected.
  resolveMailbox?: () => Promise<MailboxCredentials | null>;
  // Injected for determinism in tests.
  now?: () => Date;
  sampleDraw?: () => number;
}

/**
 * Execute the current step for one lead. Returns the resulting state (or the
 * unchanged state when the lead is parked awaiting a human/research/branch
 * signal).
 */
export async function executeStep(
  state: LeadSequenceState,
  steps: SequenceStep[],
  agent: ExecutorAgent,
  deps: ExecutorDeps,
): Promise<LeadSequenceState> {
  const now = deps.now?.() ?? new Date();
  const provider = deps.provider ?? getSendingProvider();

  const step =
    state.currentStepOrder === null
      ? resolveNextStep(steps, null)
      : steps.find((s) => s.stepOrder === state.currentStepOrder) ?? null;

  // Waiting leads that are due simply advance past the wait.
  if (state.status === 'waiting' || step?.stepType === 'wait') {
    return advanceLead(state, steps, { now });
  }

  if (!step) return advanceLead(state, steps, { now }); // -> complete + release

  // Research: single-run, blocks progression, then advance.
  if (step.stepType === 'research') {
    const runId = await deps.runResearch(state, step);
    if (!runId) return state; // still running / skipped — stay blocked
    return completeResearchStep(state, steps, runId);
  }

  // Call: human-required. Park (do not auto-advance) and surface it.
  if (step.stepType === 'call') {
    await logActivity({
      tenantId: agent.tenantId,
      agentId: agent.id,
      leadKey: state.leadKey,
      activityType: 'call_ready',
      payload: { stepOrder: step.stepOrder },
    });
    return state;
  }

  // Branch: without an engagement signal yet, fall through to the next step.
  if (step.stepType === 'branch') {
    return advanceLead(state, steps, { now });
  }

  // Email: generate → gate → send or hold for review.
  if (step.stepType === 'email') {
    // Compliance: never contact a suppressed (opted-out) person — exit them.
    if (await isSuppressed(agent.tenantId, state.leadKey)) {
      await logActivity({ tenantId: agent.tenantId, agentId: agent.id, leadKey: state.leadKey, activityType: 'email_sent', payload: { skipped: 'suppressed' } });
      await exitLead(state, 'suppressed');
      return { ...state, status: 'exited' };
    }

    const emails = await deps.generateEmails(state);
    const email = selectEmail(emails, step);
    if (!email) {
      logger.warn({ stateId: state.id, stepOrder: step.stepOrder }, 'no email for step; skipping');
      return advanceLead(state, steps, { now });
    }

    const gate = evaluatePreSend({ subject: email.subject, body: email.body }, agent.cannotDo);
    const action = planStepExecution(step, agent.sendAutonomy, gate);

    if (action.kind === 'draft_pending_review') {
      await supabaseAdmin.from('outbound_messages').insert({
        tenant_id: agent.tenantId,
        agent_id: agent.id,
        lead_id: state.leadId,
        lead_key: state.leadKey,
        step_order: step.stepOrder,
        email_number: email.email,
        subject: email.subject,
        body: email.body,
        status: 'pending_review',
        review_reason: action.reason,
        matched_topics: action.matchedTopics,
      });
      await supabaseAdmin
        .from('lead_sequence_state')
        .update({ status: 'paused_approval', pause_reason: action.reason, updated_at: now.toISOString() })
        .eq('id', state.id)
        .eq('tenant_id', state.tenantId);
      await logActivity({
        tenantId: agent.tenantId,
        agentId: agent.id,
        leadKey: state.leadKey,
        activityType: 'email_pending_review',
        payload: { reason: action.reason, matchedTopics: action.matchedTopics, stepOrder: step.stepOrder },
      });
      return { ...state, status: 'paused_approval', pauseReason: action.reason };
    }

    // action.kind === 'send' — attach the compliance footer + one-click unsubscribe.
    const toEmail = (await deps.resolveRecipient(state)) ?? '';
    const mailbox = deps.resolveMailbox ? (await deps.resolveMailbox()) ?? undefined : undefined;
    const unsubUrl = unsubscribeUrl(buildUnsubToken(agent.tenantId, state.leadKey));
    const body = appendComplianceFooter(email.body, { unsubUrl, mailingAddress: agent.mailingAddress });
    const result = await provider.send(
      {
        tenantId: agent.tenantId,
        agentId: agent.id,
        leadId: state.leadId,
        leadKey: state.leadKey,
        toEmail,
        subject: email.subject,
        body,
      },
      { mailbox, unsubscribeUrl: unsubUrl ?? undefined },
    );

    await supabaseAdmin.from('outbound_messages').insert({
      tenant_id: agent.tenantId,
      agent_id: agent.id,
      lead_id: state.leadId,
      lead_key: state.leadKey,
      step_order: step.stepOrder,
      email_number: email.email,
      subject: email.subject,
      body,
      status: result.status === 'sent' ? 'sent' : 'failed',
      provider: provider.name,
      provider_message_id: result.providerMessageId,
      error: result.error ?? null,
      sent_at: result.status === 'sent' ? now.toISOString() : null,
    });

    await logActivity({
      tenantId: agent.tenantId,
      agentId: agent.id,
      leadKey: state.leadKey,
      activityType: 'email_sent',
      payload: { emailNumber: email.email, providerMessageId: result.providerMessageId, status: result.status },
    });

    // QA spot-check: auto-sent content only, rate-based, non-blocking.
    const draw = deps.sampleDraw?.() ?? Math.random();
    if (result.status === 'sent' && shouldSample(agent.sendAutonomy, draw)) {
      await recordSample({ tenantId: agent.tenantId, agentId: agent.id, leadKey: state.leadKey });
    }

    return advanceLead(state, steps, { now });
  }

  return state;
}

// Resume a lead that was held for approval once its message is approved/sent.
export async function resumeAfterApproval(
  state: LeadSequenceState,
  steps: SequenceStep[],
  now: Date = new Date(),
): Promise<LeadSequenceState> {
  return advanceLead(state, steps, { now });
}

/**
 * Apply an engagement signal to a lead sitting on a Branch step, routing it to
 * the branch target (or the natural next step when no condition matches).
 */
export async function applyBranchSignal(
  state: LeadSequenceState,
  steps: SequenceStep[],
  signal: EngagementSignal,
  now: Date = new Date(),
): Promise<LeadSequenceState> {
  const step = steps.find((s) => s.stepOrder === state.currentStepOrder);
  if (!step || step.stepType !== 'branch') return state;
  const target = evaluateBranch(step.config as never, signal);
  return advanceLead(state, steps, target !== null ? { toOrder: target, now } : { now });
}

/**
 * Scheduler entry point: execute every due lead for a tenant. The route/cron
 * layer supplies the deps (research/email generators, recipient resolver).
 */
export async function runDueLeads(
  tenantId: string,
  agentsById: Map<string, ExecutorAgent>,
  stepsByAgent: Map<string, SequenceStep[]>,
  deps: ExecutorDeps,
): Promise<number> {
  const now = deps.now?.() ?? new Date();
  const { data, error } = await supabaseAdmin
    .from('lead_sequence_state')
    .select('*')
    .eq('tenant_id', tenantId)
    .in('status', ['active', 'blocked_research', 'waiting']);

  if (error) {
    logger.error({ err: error, tenantId }, 'runDueLeads query failed');
    return 0;
  }

  let executed = 0;
  for (const row of data ?? []) {
    const state = mapState(row as Record<string, unknown>);
    if (!isDue(state, now)) continue;
    const agent = agentsById.get(state.agentId);
    const steps = stepsByAgent.get(state.agentId);
    if (!agent || !steps) continue;
    try {
      await executeStep(state, steps, agent, deps);
      executed += 1;
    } catch (err) {
      logger.error({ err, stateId: state.id }, 'executeStep failed for lead');
    }
  }
  return executed;
}

function mapState(row: Record<string, unknown>): LeadSequenceState {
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
