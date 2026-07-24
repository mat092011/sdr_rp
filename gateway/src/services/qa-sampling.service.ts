// Agent Creator — Phase 1c: content QA sampling loop.
//
// Approval-gated sends are implicitly reviewed; 'auto' sends are not, once trust
// is established — so quality drift would go undetected. This periodically
// spot-checks a SAMPLE of auto-sent content (not full review) and scores it
// 1-5; below threshold flags the agent. It is a MONITOR, never a gate — it does
// not block or delay sends, only surfaces drift after the fact.

import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { logActivity } from './activity-log.service.js';
import {
  createAppError,
  DEFAULT_QA_SAMPLE_RATE,
  DEFAULT_QA_THRESHOLD,
} from '../types/index.js';
import type { ContentQaSample } from '../types/index.js';

/**
 * Decide whether a given send should be sampled for QA. Pure; the caller
 * supplies the random draw (0..1) so it is deterministic under test. Only
 * auto-sent content is sampled — approval-gated sends were already reviewed.
 */
export function shouldSample(
  sendAutonomy: string,
  draw: number,
  rate: number = DEFAULT_QA_SAMPLE_RATE,
): boolean {
  if (sendAutonomy !== 'auto') return false;
  return draw < rate;
}

/**
 * A recorded score is a flag when it falls below the threshold. Pure.
 */
export function isFlagged(score: number, threshold: number = DEFAULT_QA_THRESHOLD): boolean {
  return score < threshold;
}

function mapRow(row: Record<string, unknown>): ContentQaSample {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    agentId: row.agent_id as string,
    emailId: (row.email_id as string | null) ?? null,
    leadKey: (row.lead_key as string | null) ?? null,
    score: (row.score as number | null) ?? null,
    threshold: row.threshold as number,
    flagged: row.flagged as boolean,
    notes: (row.notes as string | null) ?? null,
    sampledAt: row.sampled_at as string,
    scoredAt: (row.scored_at as string | null) ?? null,
  };
}

/**
 * Record that a send was picked for QA (unscored). Surfaced to the in-app
 * review feed for a human to score later.
 */
export async function recordSample(params: {
  tenantId: string;
  agentId: string;
  emailId?: string | null;
  leadKey?: string | null;
  threshold?: number;
}): Promise<ContentQaSample> {
  const { data, error } = await supabaseAdmin
    .from('content_qa_samples')
    .insert({
      tenant_id: params.tenantId,
      agent_id: params.agentId,
      email_id: params.emailId ?? null,
      lead_key: params.leadKey ?? null,
      threshold: params.threshold ?? DEFAULT_QA_THRESHOLD,
    })
    .select('*')
    .single();

  if (error) {
    logger.error({ err: error, tenantId: params.tenantId, agentId: params.agentId }, 'recordSample failed');
    throw createAppError('QA_SAMPLE_FAILED', 'Could not record QA sample', 500);
  }

  await logActivity({
    tenantId: params.tenantId,
    agentId: params.agentId,
    leadKey: params.leadKey ?? null,
    activityType: 'qa_sample',
    payload: { sampleId: (data as { id: string }).id, stage: 'recorded' },
  });

  return mapRow(data as Record<string, unknown>);
}

/**
 * Attach a human score to a sample; sets the flag when below threshold and logs
 * it. Returns the updated sample.
 */
export async function scoreSample(params: {
  tenantId: string;
  sampleId: string;
  score: number;
  notes?: string;
}): Promise<ContentQaSample> {
  if (!Number.isInteger(params.score) || params.score < 1 || params.score > 5) {
    throw createAppError('QA_SCORE_INVALID', 'Score must be an integer 1-5', 400);
  }

  const existing = await supabaseAdmin
    .from('content_qa_samples')
    .select('threshold, agent_id, lead_key')
    .eq('id', params.sampleId)
    .eq('tenant_id', params.tenantId)
    .single();

  if (existing.error || !existing.data) {
    throw createAppError('QA_SAMPLE_NOT_FOUND', 'QA sample not found', 404);
  }

  const threshold = (existing.data as { threshold: number }).threshold;
  const flagged = isFlagged(params.score, threshold);

  const { data, error } = await supabaseAdmin
    .from('content_qa_samples')
    .update({
      score: params.score,
      flagged,
      notes: params.notes ?? null,
      scored_at: new Date().toISOString(),
    })
    .eq('id', params.sampleId)
    .eq('tenant_id', params.tenantId)
    .select('*')
    .single();

  if (error) {
    logger.error({ err: error, sampleId: params.sampleId }, 'scoreSample failed');
    throw createAppError('QA_SCORE_FAILED', 'Could not score QA sample', 500);
  }

  await logActivity({
    tenantId: params.tenantId,
    agentId: (existing.data as { agent_id: string }).agent_id,
    leadKey: (existing.data as { lead_key: string | null }).lead_key,
    actor: 'user',
    activityType: 'qa_sample',
    payload: { sampleId: params.sampleId, stage: 'scored', score: params.score, flagged },
  });

  return mapRow(data as Record<string, unknown>);
}
