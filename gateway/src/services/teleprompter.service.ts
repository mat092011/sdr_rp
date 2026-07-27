// Phase 2: teleprompter session store + cue-context loading.
//
// A session persists the speaker-tagged transcript + generated cues for a live
// call, scoped to the owning user. Writes go through the service role; all
// queries are tenant+user scoped (the loop runs inside an authed request).

import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { getResearchRun } from './research.service.js';
import { createAppError } from '../types/index.js';
import type {
  Cue,
  CueContext,
  TeleprompterSession,
  TeleprompterSource,
  TranscriptSegment,
} from '../types/index.js';

function mapRow(row: Record<string, unknown>): TeleprompterSession {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    userId: row.user_id as string,
    agentId: (row.agent_id as string | null) ?? null,
    leadId: (row.lead_id as string | null) ?? null,
    researchRunId: (row.research_run_id as string | null) ?? null,
    source: row.source as TeleprompterSource,
    status: row.status as TeleprompterSession['status'],
    transcript: (row.transcript as TranscriptSegment[] | null) ?? [],
    cues: (row.cues as Cue[] | null) ?? [],
    startedAt: row.started_at as string,
    endedAt: (row.ended_at as string | null) ?? null,
    updatedAt: row.updated_at as string,
  };
}

export async function createTeleprompterSession(params: {
  tenantId: string;
  userId: string;
  agentId?: string | null;
  leadId?: string | null;
  researchRunId?: string | null;
  source?: TeleprompterSource;
}): Promise<TeleprompterSession> {
  const { data, error } = await supabaseAdmin
    .from('teleprompter_sessions')
    .insert({
      tenant_id: params.tenantId,
      user_id: params.userId,
      agent_id: params.agentId ?? null,
      lead_id: params.leadId ?? null,
      research_run_id: params.researchRunId ?? null,
      source: params.source ?? 'browser',
    })
    .select('*')
    .single();
  if (error) {
    logger.error({ err: error, tenantId: params.tenantId }, 'createTeleprompterSession failed');
    throw createAppError('TELEPROMPTER_CREATE_FAILED', 'Could not start teleprompter session', 500);
  }
  return mapRow(data as Record<string, unknown>);
}

export async function getTeleprompterSession(id: string, tenantId: string, userId: string): Promise<TeleprompterSession | null> {
  const { data } = await supabaseAdmin
    .from('teleprompter_sessions')
    .select('*')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('user_id', userId)
    .maybeSingle();
  return data ? mapRow(data as Record<string, unknown>) : null;
}

/**
 * Append a transcript segment and (optionally) newly generated cues in one
 * write. Returns the updated session. Only the owner may write.
 */
export async function appendSegmentAndCues(
  session: TeleprompterSession,
  segment: TranscriptSegment,
  cues: Cue[],
): Promise<TeleprompterSession> {
  const transcript = [...session.transcript, segment];
  const allCues = cues.length ? [...session.cues, ...cues] : session.cues;
  const { data, error } = await supabaseAdmin
    .from('teleprompter_sessions')
    .update({ transcript, cues: allCues, updated_at: new Date().toISOString() })
    .eq('id', session.id)
    .eq('tenant_id', session.tenantId)
    .eq('user_id', session.userId)
    .select('*')
    .single();
  if (error) {
    logger.error({ err: error, sessionId: session.id }, 'appendSegmentAndCues failed');
    throw createAppError('TELEPROMPTER_APPEND_FAILED', 'Could not save transcript segment', 500);
  }
  return mapRow(data as Record<string, unknown>);
}

export async function endTeleprompterSession(id: string, tenantId: string, userId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('teleprompter_sessions')
    .update({ status: 'ended', ended_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .eq('user_id', userId);
  if (error) {
    logger.error({ err: error, sessionId: id }, 'endTeleprompterSession failed');
    throw createAppError('TELEPROMPTER_END_FAILED', 'Could not end teleprompter session', 500);
  }
}

/**
 * Build the research context the cue engine grounds on, from the session's
 * linked research run (if any). Empty context is fine — cues just get generic.
 */
export async function loadCueContext(session: TeleprompterSession): Promise<CueContext> {
  if (!session.researchRunId) return {};
  const run = await getResearchRun(session.researchRunId, session.tenantId, session.userId);
  if (!run) return {};
  return {
    company: run.targetCompany,
    overview: run.overview,
    outreachAngle: run.outreachAngle,
    signals: (run.signals ?? []).map((s) => ({ summary: s.summary, relevance: s.relevance })),
  };
}
