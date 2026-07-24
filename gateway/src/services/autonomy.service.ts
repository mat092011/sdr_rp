// Agent Creator — Phase 1c: send-autonomy graduation.
//
// New agents start 'approval_required' (enforced by the 0044 column default).
// Graduation to 'auto' is governed by USER-DEFINED criteria, not a fixed system
// default: the system tracks against whatever thresholds the customer set and
// surfaces eligibility, but the user still triggers the actual switch — it is
// never silent.

import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { logActivity } from './activity-log.service.js';
import { createAppError } from '../types/index.js';
import type {
  AgentStats,
  GraduationCriteria,
  GraduationEvaluation,
} from '../types/index.js';

/**
 * Evaluate whether an agent meets its graduation criteria. Pure. Only criteria
 * the customer actually set are checked; an agent with no criteria set is NOT
 * eligible (you cannot graduate against an empty bar).
 */
export function evaluateGraduation(
  criteria: GraduationCriteria,
  stats: AgentStats,
): GraduationEvaluation {
  const checks: GraduationEvaluation['checks'] = [];

  if (criteria.minSendCount !== undefined) {
    checks.push({
      criterion: 'minSendCount',
      required: criteria.minSendCount,
      actual: stats.sendCount,
      met: stats.sendCount >= criteria.minSendCount,
    });
  }
  if (criteria.minPositiveReplyRate !== undefined) {
    checks.push({
      criterion: 'minPositiveReplyRate',
      required: criteria.minPositiveReplyRate,
      actual: stats.positiveReplyRate,
      met: stats.positiveReplyRate >= criteria.minPositiveReplyRate,
    });
  }
  if (criteria.minDaysActive !== undefined) {
    checks.push({
      criterion: 'minDaysActive',
      required: criteria.minDaysActive,
      actual: stats.daysActive,
      met: stats.daysActive >= criteria.minDaysActive,
    });
  }

  const eligible = checks.length > 0 && checks.every((c) => c.met);
  return { eligible, checks };
}

/**
 * Switch an agent to 'auto'. Refuses unless the agent currently meets its
 * graduation criteria — the switch is user-triggered but not unconditional.
 * Records the change on the activity log.
 */
export async function switchToAuto(params: {
  tenantId: string;
  agentId: string;
  userId: string;
  criteria: GraduationCriteria;
  stats: AgentStats;
}): Promise<GraduationEvaluation> {
  const { tenantId, agentId, userId, criteria, stats } = params;
  const evaluation = evaluateGraduation(criteria, stats);

  if (!evaluation.eligible) {
    throw createAppError(
      'NOT_GRADUATION_ELIGIBLE',
      'Agent does not yet meet its graduation criteria for auto-send',
      403,
    );
  }

  const { error } = await supabaseAdmin
    .from('campaigns')
    .update({ send_autonomy: 'auto', updated_at: new Date().toISOString() })
    .eq('id', agentId)
    .eq('tenant_id', tenantId);

  if (error) {
    logger.error({ err: error, tenantId, agentId }, 'switchToAuto failed');
    throw createAppError('AUTONOMY_UPDATE_FAILED', 'Could not update send autonomy', 500);
  }

  await logActivity({
    tenantId,
    agentId,
    actor: 'user',
    activityType: 'autonomy_changed',
    payload: { to: 'auto', by: userId, checks: evaluation.checks },
  });

  return evaluation;
}

/**
 * Revert an agent to approval_required (always allowed — tightening never needs
 * a gate).
 */
export async function switchToApprovalRequired(params: {
  tenantId: string;
  agentId: string;
  userId: string;
}): Promise<void> {
  const { tenantId, agentId, userId } = params;
  const { error } = await supabaseAdmin
    .from('campaigns')
    .update({ send_autonomy: 'approval_required', updated_at: new Date().toISOString() })
    .eq('id', agentId)
    .eq('tenant_id', tenantId);

  if (error) {
    logger.error({ err: error, tenantId, agentId }, 'switchToApprovalRequired failed');
    throw createAppError('AUTONOMY_UPDATE_FAILED', 'Could not update send autonomy', 500);
  }

  await logActivity({
    tenantId,
    agentId,
    actor: 'user',
    activityType: 'autonomy_changed',
    payload: { to: 'approval_required', by: userId },
  });
}
