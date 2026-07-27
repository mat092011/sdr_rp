// Agent Creator — Phase 1d route-wiring support.
//
// An Agent IS a campaigns row (extended in 0044). These helpers cover the
// agent-specific reads/writes the routes need: config, the sequence step list,
// stats for graduation, and the approval queue. Access is authorized in the
// route via campaign ownership (getCampaign) before any of these run.

import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { createAppError } from '../types/index.js';
import type {
  AgentBoundaryRule,
  AgentStats,
  GraduationCriteria,
  SequenceStep,
  StepType,
} from '../types/index.js';

export interface AgentConfig {
  canDo: AgentBoundaryRule[];
  cannotDo: AgentBoundaryRule[];
  sendAutonomy: string;
  graduationCriteria: GraduationCriteria;
  segmentType: string | null;
  segmentSize: number | null;
}

export interface AgentConfigPatch {
  canDo?: AgentBoundaryRule[];
  cannotDo?: AgentBoundaryRule[];
  graduationCriteria?: GraduationCriteria;
  segmentType?: string | null;
  segmentSize?: number | null;
}

export async function getAgentConfig(agentId: string, tenantId: string): Promise<AgentConfig | null> {
  const { data, error } = await supabaseAdmin
    .from('campaigns')
    .select('can_do, cannot_do, send_autonomy, graduation_criteria, segment_type, segment_size')
    .eq('id', agentId)
    .eq('tenant_id', tenantId)
    .maybeSingle();

  if (error) {
    logger.error({ err: error, agentId }, 'getAgentConfig failed');
    throw createAppError('AGENT_READ_FAILED', 'Could not read agent config', 500);
  }
  if (!data) return null;
  const row = data as Record<string, unknown>;
  return {
    canDo: (row.can_do as AgentBoundaryRule[] | null) ?? [],
    cannotDo: (row.cannot_do as AgentBoundaryRule[] | null) ?? [],
    sendAutonomy: row.send_autonomy as string,
    graduationCriteria: (row.graduation_criteria as GraduationCriteria | null) ?? {},
    segmentType: (row.segment_type as string | null) ?? null,
    segmentSize: (row.segment_size as number | null) ?? null,
  };
}

export async function updateAgentConfig(
  agentId: string,
  tenantId: string,
  patch: AgentConfigPatch,
): Promise<AgentConfig> {
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.canDo !== undefined) update.can_do = patch.canDo;
  if (patch.cannotDo !== undefined) update.cannot_do = patch.cannotDo;
  if (patch.graduationCriteria !== undefined) update.graduation_criteria = patch.graduationCriteria;
  if (patch.segmentType !== undefined) update.segment_type = patch.segmentType;
  if (patch.segmentSize !== undefined) update.segment_size = patch.segmentSize;

  const { error } = await supabaseAdmin
    .from('campaigns')
    .update(update)
    .eq('id', agentId)
    .eq('tenant_id', tenantId);

  if (error) {
    logger.error({ err: error, agentId }, 'updateAgentConfig failed');
    // A bad segment_type FK or out-of-range segment_size surfaces here.
    throw createAppError('AGENT_CONFIG_INVALID', error.message, 400);
  }
  const cfg = await getAgentConfig(agentId, tenantId);
  if (!cfg) throw createAppError('NOT_FOUND', 'Agent not found', 404);
  return cfg;
}

export interface StepInput {
  stepOrder: number;
  stepType: StepType;
  config?: Record<string, unknown>;
}

/**
 * Replace an agent's whole ordered step list in one shot (the builder saves the
 * full sequence). Done inside a delete+insert; the UNIQUE(agent_id, step_order)
 * constraint guards ordering integrity.
 */
export async function replaceSteps(
  agentId: string,
  tenantId: string,
  steps: StepInput[],
): Promise<SequenceStep[]> {
  const del = await supabaseAdmin.from('sequence_steps').delete().eq('agent_id', agentId).eq('tenant_id', tenantId);
  if (del.error) {
    logger.error({ err: del.error, agentId }, 'replaceSteps delete failed');
    throw createAppError('STEPS_WRITE_FAILED', 'Could not update steps', 500);
  }

  if (steps.length === 0) return [];

  const rows = steps.map((s) => ({
    tenant_id: tenantId,
    agent_id: agentId,
    step_order: s.stepOrder,
    step_type: s.stepType,
    config: s.config ?? {},
  }));

  const { data, error } = await supabaseAdmin.from('sequence_steps').insert(rows).select('*');
  if (error) {
    logger.error({ err: error, agentId }, 'replaceSteps insert failed');
    throw createAppError('STEPS_WRITE_FAILED', error.message, 400);
  }
  return (data ?? []).map((r) => mapStep(r as Record<string, unknown>));
}

function mapStep(row: Record<string, unknown>): SequenceStep {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    agentId: row.agent_id as string,
    stepOrder: row.step_order as number,
    stepType: row.step_type as StepType,
    config: (row.config as Record<string, unknown> | null) ?? {},
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

/**
 * Aggregate the stats graduation criteria are evaluated against:
 * sendCount (sent outbound), positiveReplyRate (positive replies / sent),
 * daysActive (since the agent row was created).
 */
export async function computeAgentStats(agentId: string, tenantId: string): Promise<AgentStats> {
  const sent = await supabaseAdmin
    .from('outbound_messages')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('agent_id', agentId)
    .eq('status', 'sent');

  const positive = await supabaseAdmin
    .from('reply_events')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('agent_id', agentId)
    .eq('classification', 'positive');

  const created = await supabaseAdmin
    .from('campaigns')
    .select('created_at')
    .eq('id', agentId)
    .eq('tenant_id', tenantId)
    .maybeSingle();

  const sendCount = sent.count ?? 0;
  const positiveCount = positive.count ?? 0;
  const createdAt = (created.data as { created_at?: string } | null)?.created_at;
  const daysActive = createdAt
    ? Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000)
    : 0;

  return {
    sendCount,
    positiveReplyRate: sendCount > 0 ? positiveCount / sendCount : 0,
    daysActive,
  };
}
