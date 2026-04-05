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
