import { supabaseAdmin } from '../lib/supabase.js';
import type { EventType, FeatureType, UsageEventMetadata } from '../types/index.js';

export interface TrackParams {
  tenantId: string;
  userId: string;
  eventType: EventType;
  feature: FeatureType;
  tokensIn?: number;
  tokensOut?: number;
  aiProvider?: string;
  aiModel?: string;
  metadata?: UsageEventMetadata;
}

export async function track(params: TrackParams): Promise<void> {
  const { error } = await supabaseAdmin.from('usage_events').insert({
    tenant_id: params.tenantId,
    user_id: params.userId,
    event_type: params.eventType,
    feature: params.feature,
    tokens_in: params.tokensIn ?? 0,
    tokens_out: params.tokensOut ?? 0,
    ai_provider: params.aiProvider ?? null,
    ai_model: params.aiModel ?? null,
    metadata: params.metadata ?? {},
  });

  if (error) {
    // Log but don't throw — usage tracking failure should not break the main flow
    console.error('Usage tracking failed:', error);
  }
}

/** Start of the current UTC day as an ISO timestamp (the demo-limit window). */
function startOfUtcDayISO(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

/**
 * Count a tenant's usage events of the given type(s) since the start of the UTC
 * day. Source of truth for real-time demo limits — reads `usage_events` directly
 * (indexed by idx_usage_events_tenant_type) instead of the hourly `usage_daily`
 * aggregate, which is empty until pg_cron runs (and pg_cron is disabled in prod).
 */
export async function countEventsToday(
  tenantId: string,
  eventTypes: EventType[],
): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('usage_events')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .in('event_type', eventTypes)
    .gte('created_at', startOfUtcDayISO());

  if (error) throw error;
  return count ?? 0;
}

/** Sum of tokens_in + tokens_out a tenant has spent since the start of the UTC day. */
export async function sumTokensToday(tenantId: string): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('usage_events')
    .select('tokens_in, tokens_out')
    .eq('tenant_id', tenantId)
    .gte('created_at', startOfUtcDayISO());

  if (error) throw error;
  return (data ?? []).reduce(
    (sum, r) => sum + ((r.tokens_in as number) ?? 0) + ((r.tokens_out as number) ?? 0),
    0,
  );
}

export async function getDailyUsage(
  tenantId: string,
  date: string,
): Promise<{
  emails_generated: number;
  signals_researched: number;
  calls_completed: number;
  tokens_in: number;
  tokens_out: number;
  active_users: number;
} | null> {
  const { data } = await supabaseAdmin
    .from('usage_daily')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('date', date)
    .single();

  return data as {
    emails_generated: number;
    signals_researched: number;
    calls_completed: number;
    tokens_in: number;
    tokens_out: number;
    active_users: number;
  } | null;
}
