import { getDb } from '../../lib/db.js';
import type { ExperimentArm, ExperimentArms, TenantSettings, UsageEventMetadata } from '../../types/index.js';

// E15 — A/B switches pinned per call (docs/strategy/roadmap.md, `E15`), step 1.
//
// Each experiment is `on` or `off` per tenant (`settings.experiments.<key>`). The arm is decided once,
// at POST /ai/call-session/start, and pinned on the `call_sessions` row for the whole call — the same
// place and the same reason as the TTS engine: the client is told its arm and never chooses one, and a
// settings edit mid-call cannot move a call between arms. Every usage row the call writes carries the
// arm, so an A/B analysis is a GROUP BY over `usage_events`; the `call_sessions` row itself is swept
// 24 h after the call ends (migration 0022), so it is not something to join against later.

/** The arm each experiment runs in when the tenant says nothing: the behaviour before E15. */
export const DEFAULT_EXPERIMENT_ARMS: Readonly<ExperimentArms> = { fillers: 'on' };

function isArm(value: unknown): value is ExperimentArm {
  return value === 'on' || value === 'off';
}

/**
 * The arms for a new call, from the tenant's settings. Pure, so the policy is testable without a
 * database.
 *
 * `settings` is hand-edited jsonb, unvalidated on the way in. Anything that is not exactly `'on'` or
 * `'off'` — a boolean, a share meant for step 2, a typo — resolves to the default arm, never to
 * whichever branch a truthiness check would pick: a switch that half-works is worse for an A/B than
 * one that visibly does nothing.
 */
export function resolveExperimentArms(settings: TenantSettings | undefined): ExperimentArms {
  const arms: ExperimentArms = { ...DEFAULT_EXPERIMENT_ARMS };
  const configured = settings?.experiments as Record<string, unknown> | undefined;
  for (const key of Object.keys(arms) as (keyof ExperimentArms)[]) {
    const value = configured?.[key];
    if (isArm(value)) arms[key] = value;
  }
  return arms;
}

/**
 * The usage-metadata fragment for one call: its id and the arms pinned on it.
 *
 * `{}` when there is no usable session — no id (a client that predates E15, a direct harness call),
 * an id belonging to another tenant or user, or a failed lookup — so those rows go unstamped rather
 * than carrying an id nobody verified. A row written before E15 has no arms and is stamped with its id
 * only, never with a guessed default.
 *
 * No status filter: the completion is written after the row has stopped being `active`.
 * Telemetry must never fail the turn it describes, so every error resolves to `{}`.
 */
export async function callArmsMetadata(
  tenantId: string,
  userId: string,
  callSessionId: string | undefined,
): Promise<Pick<UsageEventMetadata, 'callSessionId' | 'arms'>> {
  if (!callSessionId) return {};

  let row: { experiment_arms: ExperimentArms | null } | undefined;
  try {
    row = await getDb()
      .selectFrom('call_sessions')
      .select('experiment_arms')
      .where('id', '=', callSessionId)
      .where('tenant_id', '=', tenantId)
      .where('user_id', '=', userId)
      .executeTakeFirst();
  } catch {
    return {};
  }

  if (!row) return {};
  return row.experiment_arms ? { callSessionId, arms: row.experiment_arms } : { callSessionId };
}
