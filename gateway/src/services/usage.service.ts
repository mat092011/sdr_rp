import { getDb, json } from '../lib/db.js';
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
  try {
    await getDb()
      .insertInto('usage_events')
      .values({
        tenant_id: params.tenantId,
        user_id: params.userId,
        event_type: params.eventType,
        feature: params.feature,
        tokens_in: params.tokensIn ?? 0,
        tokens_out: params.tokensOut ?? 0,
        ai_provider: params.aiProvider ?? null,
        ai_model: params.aiModel ?? null,
        metadata: json(params.metadata ?? {}),
      })
      .execute();
  } catch (error) {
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
  const result = await getDb()
    .selectFrom('usage_events')
    .select((eb) => eb.fn.countAll().as('count'))
    .where('tenant_id', '=', tenantId)
    .where('event_type', 'in', eventTypes)
    .where('created_at', '>=', new Date(startOfUtcDayISO()))
    .executeTakeFirstOrThrow();

  return Number(result.count);
}

/** Sum of tokens_in + tokens_out a tenant has spent since the start of the UTC day. */
export async function sumTokensToday(tenantId: string): Promise<number> {
  const rows = await getDb()
    .selectFrom('usage_events')
    .select(['tokens_in', 'tokens_out'])
    .where('tenant_id', '=', tenantId)
    .where('created_at', '>=', new Date(startOfUtcDayISO()))
    .execute();

  return rows.reduce(
    (sum, row) => sum + Number(row.tokens_in ?? 0) + Number(row.tokens_out ?? 0),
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
  let row;
  try {
    row = await getDb()
      .selectFrom('usage_daily')
      .select([
        'emails_generated',
        'signals_researched',
        'calls_completed',
        'tokens_in',
        'tokens_out',
        'active_users',
      ])
      .where('tenant_id', '=', tenantId)
      .where('date', '=', date)
      .executeTakeFirstOrThrow();
  } catch {
    // Preserve the existing nullable result for a missing row or failed lookup.
    return null;
  }

  return {
    emails_generated: row.emails_generated,
    signals_researched: row.signals_researched,
    calls_completed: row.calls_completed,
    tokens_in: Number(row.tokens_in),
    tokens_out: Number(row.tokens_out),
    active_users: row.active_users,
  };
}
