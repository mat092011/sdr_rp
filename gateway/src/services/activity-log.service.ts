import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import type { AgentActivity, AgentActivityActor, AgentActivityType } from '../types/index.js';

// The append-only agent activity log is the structured record a future CRM-sync
// layer reads from (see migration 0044). Write to it from every material agent
// action; never UPDATE/DELETE rows.

export interface LogActivityInput {
  tenantId: string;
  agentId?: string | null;
  leadKey?: string | null;
  leadId?: string | null;
  actor?: AgentActivityActor;
  // Accepts the known union or any future free-text type (DB is untyped here).
  activityType: AgentActivityType | (string & {});
  payload?: Record<string, unknown>;
}

function mapRow(row: Record<string, unknown>): AgentActivity {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    agentId: (row.agent_id as string | null) ?? null,
    leadKey: (row.lead_key as string | null) ?? null,
    leadId: (row.lead_id as string | null) ?? null,
    actor: row.actor as AgentActivityActor,
    activityType: row.activity_type as string,
    payload: (row.payload as Record<string, unknown> | null) ?? {},
    createdAt: row.created_at as string,
  };
}

/**
 * Append one activity row. Mirrors usageService.track(): logs and swallows its
 * own errors so a logging failure never breaks the caller's main flow.
 */
export async function logActivity(input: LogActivityInput): Promise<void> {
  const { error } = await supabaseAdmin.from('agent_activity_log').insert({
    tenant_id: input.tenantId,
    agent_id: input.agentId ?? null,
    lead_key: input.leadKey ?? null,
    lead_id: input.leadId ?? null,
    actor: input.actor ?? 'system',
    activity_type: input.activityType,
    payload: input.payload ?? {},
  });

  if (error) {
    logger.error(
      { err: error, tenantId: input.tenantId, activityType: input.activityType },
      'agent_activity_log insert failed',
    );
  }
}

/**
 * Read recent activity for a tenant, newest first. `agentId` narrows to one
 * agent. Used by the in-app review feed and (later) the export/webhook surface.
 */
export async function listActivity(
  tenantId: string,
  opts: { agentId?: string; limit?: number } = {},
): Promise<AgentActivity[]> {
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 500);
  let query = supabaseAdmin
    .from('agent_activity_log')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (opts.agentId) query = query.eq('agent_id', opts.agentId);

  const { data, error } = await query;
  if (error) {
    logger.error({ err: error, tenantId }, 'agent_activity_log list failed');
    return [];
  }

  return (data ?? []).map((row) => mapRow(row as Record<string, unknown>));
}
