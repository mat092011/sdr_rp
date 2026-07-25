// Agent Creator — Phase 1b sequence engine.
//
// Owns sequence CONTROL FLOW and per-lead state transitions. It does NOT
// perform side effects (sending email, running research, minting call sessions)
// — a later executor/scheduler (Phase 1c/1d) performs those and feeds results
// back via the transition helpers here. This split keeps the decision logic
// pure and unit-testable while the side-effecting parts land with their phases.

import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { claimLead, releaseLead } from './lead-ledger.service.js';
import { logActivity } from './activity-log.service.js';
import { isSuppressed } from './compliance.service.js';
import { createAppError, DEFAULT_LEAD_COOLDOWN_DAYS } from '../types/index.js';
import type {
  BranchStepConfig,
  EngagementSignal,
  LeadSequenceState,
  LeadSequenceStatus,
  SequenceStep,
} from '../types/index.js';

// ── Pure decision logic (unit-tested; no DB, no side effects) ─────────────

/**
 * The step a lead should sit on after `fromOrder`. `fromOrder` null means "the
 * start of the sequence". Returns the next step by ascending step_order, or
 * null when the sequence is finished. Steps need not be pre-sorted.
 */
export function resolveNextStep(
  steps: SequenceStep[],
  fromOrder: number | null,
): SequenceStep | null {
  const sorted = [...steps].sort((a, b) => a.stepOrder - b.stepOrder);
  if (fromOrder === null) return sorted[0] ?? null;
  return sorted.find((s) => s.stepOrder > fromOrder) ?? null;
}

/** Find a step by its order (branch targets reference step_order). */
export function stepByOrder(steps: SequenceStep[], order: number): SequenceStep | null {
  return steps.find((s) => s.stepOrder === order) ?? null;
}

/**
 * Resolve a Branch step to a target step_order given an engagement signal.
 * First matching condition wins; otherwise the configured default; otherwise
 * null (which the caller treats as "fall through to the next step").
 */
export function evaluateBranch(config: BranchStepConfig, signal: EngagementSignal): number | null {
  const match = config.conditions?.find((c) => c.signal === signal);
  if (match) return match.targetStepOrder;
  return config.defaultTargetStepOrder ?? null;
}

/**
 * The lead status implied by sitting on a given step. Research blocks
 * progression; Wait parks the lead; every other step is immediately actionable.
 * A null step means the sequence is complete.
 */
export function statusForStep(step: SequenceStep | null): LeadSequenceStatus {
  if (!step) return 'completed';
  if (step.stepType === 'research') return 'blocked_research';
  if (step.stepType === 'wait') return 'waiting';
  return 'active';
}

/** Call steps are always human-required regardless of the agent's autonomy. */
export function isHumanRequiredStep(step: SequenceStep): boolean {
  return step.stepType === 'call';
}

// ── Persistence + orchestration (DB) ──────────────────────────────────────

function mapStep(row: Record<string, unknown>): SequenceStep {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    agentId: row.agent_id as string,
    stepOrder: row.step_order as number,
    stepType: row.step_type as SequenceStep['stepType'],
    config: (row.config as Record<string, unknown> | null) ?? {},
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapState(row: Record<string, unknown>): LeadSequenceState {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    agentId: row.agent_id as string,
    leadId: row.lead_id as string,
    leadKey: row.lead_key as string,
    currentStepOrder: (row.current_step_order as number | null) ?? null,
    status: row.status as LeadSequenceStatus,
    nextRunAt: (row.next_run_at as string | null) ?? null,
    pauseReason: (row.pause_reason as string | null) ?? null,
    lastResearchRunId: (row.last_research_run_id as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export async function getSteps(tenantId: string, agentId: string): Promise<SequenceStep[]> {
  const { data, error } = await supabaseAdmin
    .from('sequence_steps')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('agent_id', agentId)
    .order('step_order', { ascending: true });

  if (error) {
    logger.error({ err: error, tenantId, agentId }, 'getSteps failed');
    throw createAppError('SEQUENCE_STEPS_READ_FAILED', 'Could not load sequence steps', 500);
  }
  return (data ?? []).map((r) => mapStep(r as Record<string, unknown>));
}

/**
 * Place a lead at the start of an agent's sequence. Acquires the cross-agent
 * lock first (lead_ledger); returns null when the lead is locked by another
 * agent or in cooldown — the caller reports the collision rather than
 * double-enrolling. The lead's starting status is derived from the first step.
 */
export async function startLeadInSequence(params: {
  tenantId: string;
  agentId: string;
  leadId: string;
  leadKey: string;
}): Promise<LeadSequenceState | null> {
  const { tenantId, agentId, leadId, leadKey } = params;

  // Compliance: a suppressed (opted-out) person can never be enrolled.
  if (await isSuppressed(tenantId, leadKey)) {
    await logActivity({ tenantId, agentId, leadId, leadKey, activityType: 'lead_claim_blocked', payload: { reason: 'suppressed' } });
    return null;
  }

  const lock = await claimLead(tenantId, agentId, leadKey);
  if (!lock) {
    await logActivity({
      tenantId,
      agentId,
      leadId,
      leadKey,
      activityType: 'lead_claim_blocked',
      payload: { reason: 'active_elsewhere_or_cooldown' },
    });
    return null;
  }

  const steps = await getSteps(tenantId, agentId);
  const first = resolveNextStep(steps, null);
  const status = statusForStep(first);

  const { data, error } = await supabaseAdmin
    .from('lead_sequence_state')
    .upsert(
      {
        tenant_id: tenantId,
        agent_id: agentId,
        lead_id: leadId,
        lead_key: leadKey,
        current_step_order: first?.stepOrder ?? null,
        status,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'agent_id,lead_id' },
    )
    .select('*')
    .single();

  if (error) {
    logger.error({ err: error, tenantId, agentId, leadId }, 'startLeadInSequence failed');
    throw createAppError('SEQUENCE_START_FAILED', 'Could not start lead in sequence', 500);
  }

  await logActivity({
    tenantId,
    agentId,
    leadId,
    leadKey,
    activityType: 'lead_claimed',
    payload: { firstStepOrder: first?.stepOrder ?? null, status },
  });

  return mapState(data as Record<string, unknown>);
}

/**
 * Move a lead to a specific next step order (or the natural next step when
 * `toOrder` is undefined), setting the derived status and the wait timer. When
 * there is no next step the lead completes and its lock is released, opening the
 * cooldown window.
 */
export async function advanceLead(
  state: LeadSequenceState,
  steps: SequenceStep[],
  opts: { toOrder?: number; cooldownDays?: number; now?: Date } = {},
): Promise<LeadSequenceState> {
  const now = opts.now ?? new Date();
  const next =
    opts.toOrder !== undefined
      ? stepByOrder(steps, opts.toOrder)
      : resolveNextStep(steps, state.currentStepOrder);

  const status = statusForStep(next);

  let nextRunAt: string | null = null;
  if (next?.stepType === 'wait') {
    const delayDays = Number((next.config as { delayDays?: number }).delayDays ?? 0);
    nextRunAt = new Date(now.getTime() + delayDays * 86_400_000).toISOString();
  }

  const patch: Record<string, unknown> = {
    current_step_order: next?.stepOrder ?? null,
    status,
    next_run_at: nextRunAt,
    updated_at: now.toISOString(),
  };

  const { data, error } = await supabaseAdmin
    .from('lead_sequence_state')
    .update(patch)
    .eq('id', state.id)
    .eq('tenant_id', state.tenantId)
    .select('*')
    .single();

  if (error) {
    logger.error({ err: error, stateId: state.id }, 'advanceLead failed');
    throw createAppError('SEQUENCE_ADVANCE_FAILED', 'Could not advance lead', 500);
  }

  if (!next) {
    // End of sequence: release the lock and open cooldown.
    await releaseLead(state.tenantId, state.leadKey, opts.cooldownDays ?? DEFAULT_LEAD_COOLDOWN_DAYS);
    await logActivity({
      tenantId: state.tenantId,
      agentId: state.agentId,
      leadId: state.leadId,
      leadKey: state.leadKey,
      activityType: 'lead_released',
      payload: { reason: 'sequence_completed' },
    });
  }

  return mapState(data as Record<string, unknown>);
}

/**
 * Feed a completed Research run back into a blocked lead and advance it.
 * Called by the executor once the (single-run) research task finishes.
 */
export async function completeResearchStep(
  state: LeadSequenceState,
  steps: SequenceStep[],
  researchRunId: string,
): Promise<LeadSequenceState> {
  const { error } = await supabaseAdmin
    .from('lead_sequence_state')
    .update({ last_research_run_id: researchRunId, updated_at: new Date().toISOString() })
    .eq('id', state.id)
    .eq('tenant_id', state.tenantId);

  if (error) {
    logger.error({ err: error, stateId: state.id }, 'completeResearchStep failed');
    throw createAppError('SEQUENCE_RESEARCH_COMPLETE_FAILED', 'Could not record research result', 500);
  }

  await logActivity({
    tenantId: state.tenantId,
    agentId: state.agentId,
    leadId: state.leadId,
    leadKey: state.leadKey,
    activityType: 'research_run',
    payload: { researchRunId },
  });

  return advanceLead({ ...state, lastResearchRunId: researchRunId }, steps);
}

/**
 * Pause a lead because a real conversational reply (positive/objection) came in.
 * The sequence stops firing scripted touches for this lead until a human acts.
 * The lock is NOT released — the lead is still owned by this agent.
 */
export async function pauseForReply(state: LeadSequenceState, reason: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('lead_sequence_state')
    .update({ status: 'paused_reply', pause_reason: reason, updated_at: new Date().toISOString() })
    .eq('id', state.id)
    .eq('tenant_id', state.tenantId);

  if (error) {
    logger.error({ err: error, stateId: state.id }, 'pauseForReply failed');
    throw createAppError('SEQUENCE_PAUSE_FAILED', 'Could not pause lead', 500);
  }
}

/** Push a lead's next run out by `days` (e.g. an out-of-office reply). */
export async function reschedule(
  state: LeadSequenceState,
  days: number,
  now: Date = new Date(),
): Promise<void> {
  const nextRunAt = new Date(now.getTime() + days * 86_400_000).toISOString();
  const { error } = await supabaseAdmin
    .from('lead_sequence_state')
    .update({ status: 'waiting', next_run_at: nextRunAt, updated_at: now.toISOString() })
    .eq('id', state.id)
    .eq('tenant_id', state.tenantId);

  if (error) {
    logger.error({ err: error, stateId: state.id }, 'reschedule failed');
    throw createAppError('SEQUENCE_RESCHEDULE_FAILED', 'Could not reschedule lead', 500);
  }
}

/** Hard-stop a lead (unsubscribe / manual removal) and release its lock. */
export async function exitLead(
  state: LeadSequenceState,
  reason: string,
  opts: { cooldownDays?: number } = {},
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('lead_sequence_state')
    .update({ status: 'exited', pause_reason: reason, updated_at: new Date().toISOString() })
    .eq('id', state.id)
    .eq('tenant_id', state.tenantId);

  if (error) {
    logger.error({ err: error, stateId: state.id }, 'exitLead failed');
    throw createAppError('SEQUENCE_EXIT_FAILED', 'Could not exit lead', 500);
  }

  await releaseLead(state.tenantId, state.leadKey, opts.cooldownDays ?? DEFAULT_LEAD_COOLDOWN_DAYS);
  await logActivity({
    tenantId: state.tenantId,
    agentId: state.agentId,
    leadId: state.leadId,
    leadKey: state.leadKey,
    activityType: 'lead_released',
    payload: { reason },
  });
}
