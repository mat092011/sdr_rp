import { sql } from 'kysely';
import { getDb, json } from '../lib/db.js';
import type { EventType, FeatureType, UsageEventMetadata } from '../types/index.js';

export interface TrackParams {
  tenantId: string;
  userId: string;
  eventType: EventType;
  feature: FeatureType;
  tokensIn?: number;
  tokensOut?: number;
  // Only OpenRouter reports one. Left undefined it stores NULL, which reads as "not reported" —
  // deliberately distinct from a genuine zero.
  costUsd?: number;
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
        cost_usd: params.costUsd ?? null,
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

/**
 * Count one user's events of the given type(s) for the whole life of the account.
 *
 * The self-serve demo's hard cap. No date predicate is the point: the allowance
 * never resets, and counting an append-only log with no delete route is what makes
 * it unresettable by the person it applies to. `tenant_id` stays in the predicate
 * even though `user_id` is unique — isolation is the gateway's job everywhere, and
 * it keeps this query honest if a user is ever moved between tenants.
 *
 * Served by idx_usage_events_user (user_id, created_at DESC); the event_type filter
 * is a heap step over the tens of rows a capped demo user can produce.
 */
export async function countUserEventsLifetime(
  tenantId: string,
  userId: string,
  eventTypes: EventType[],
): Promise<number> {
  const result = await getDb()
    .selectFrom('usage_events')
    .select((eb) => eb.fn.countAll().as('count'))
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .where('event_type', 'in', eventTypes)
    .executeTakeFirstOrThrow();

  return Number(result.count);
}

/** Lifetime token spend for one user. Summed in Postgres — the row count is unbounded in principle. */
export async function sumUserTokensLifetime(tenantId: string, userId: string): Promise<number> {
  const result = await getDb()
    .selectFrom('usage_events')
    .select((eb) => eb.fn.sum<string | null>('tokens_in').as('tokens_in'))
    .select((eb) => eb.fn.sum<string | null>('tokens_out').as('tokens_out'))
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();

  // sum() of bigint comes back as a string, and as NULL when no rows matched.
  return Number(result.tokens_in ?? 0) + Number(result.tokens_out ?? 0);
}

// How far back to look for an unbroken run of TTS fallbacks. Long enough to be confident the primary
// engine is down rather than flaky, short enough that one query stays trivial.
const FALLBACK_SCAN_LIMIT = 20;

/**
 * E8: length of the current unbroken run of TTS turns served by the *fallback* engine.
 *
 * A trailing space in a stored key took the primary engine down for a day and nobody noticed, because
 * the fallback turned a total outage into "the old voice, and slow". This is the signal that makes that
 * class of fault visible; it was already being written and nothing read it.
 *
 * Counts `fellBack` only. `noHdVoice` (female ru/uk, which Cartesia does not ship) is deliberately a
 * separate flag — counting it would make a permanent capability gap look like a live outage.
 */
export async function countConsecutiveTtsFallbacks(tenantId: string): Promise<number> {
  const rows = await getDb()
    .selectFrom('usage_events')
    .select('metadata')
    .where('tenant_id', '=', tenantId)
    .where('event_type', '=', 'tts_generated')
    .orderBy('created_at', 'desc')
    .limit(FALLBACK_SCAN_LIMIT)
    .execute();

  let run = 0;
  for (const row of rows) {
    if (row.metadata?.fellBack !== true) break;
    run += 1;
  }
  return run;
}

/**
 * E8: tenant ids whose TTS fell back to the Standard engine within the last hour.
 *
 * Deliberately coarser than countConsecutiveTtsFallbacks(): this one covers every tenant in a single
 * query so the admin list can flag them without an N+1, so it answers "worth a look?" rather than
 * "how bad?". The Keys modal shows the exact run.
 */
export async function tenantsWithRecentTtsFallback(): Promise<Set<string>> {
  const rows = await getDb()
    .selectFrom('usage_events')
    .select('tenant_id')
    .distinct()
    .where('event_type', '=', 'tts_generated')
    .where('created_at', '>=', new Date(Date.now() - 60 * 60_000))
    .where(sql<boolean>`metadata->>'fellBack' = 'true'`)
    .execute();

  return new Set(rows.map((row) => row.tenant_id));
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
