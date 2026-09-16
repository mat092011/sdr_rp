import type { FastifyRequest, FastifyReply } from 'fastify';
import type { DemoUserQuota, EventType, TenantContext } from '../types/index.js';
import { DEFAULT_DEMO_USER_QUOTA } from '../types/index.js';
import {
  countEventsToday,
  countUserEventsLifetime,
  sumTokensToday,
  sumUserTokensLifetime,
} from '../services/usage.service.js';
import { getUserQuotaOverride } from '../services/demo.service.js';

type DemoFeature = 'emails' | 'researches' | 'calls';

// Which usage_events count toward each demo feature's daily quota. Sequences
// share the email quota (sequences.ts also calls enforceDemoLimit('emails')).
//
// `email_generation_failed` / `sequence_generation_failed` are deliberately
// absent: a draft rejected by the validators is recorded for measurement but
// must not spend one of three daily slots on output the seller never received.
// Adding them here would undo migration 0014.
// Exported so a test can pin the exclusion above: the failure types being
// absent is the whole fix, and nothing else would catch them being re-added.
export const FEATURE_EVENT_TYPES: Record<DemoFeature, EventType[]> = {
  emails: ['email_generated', 'sequence_generated'],
  researches: ['signal_researched'],
  calls: ['call_completed'],
};

/** Reject if the tenant's demo has expired. Returns true if a response was sent. */
function rejectIfExpired(request: FastifyRequest, reply: FastifyReply): boolean {
  const { demoExpiresAt } = request.tenant;
  if (demoExpiresAt && new Date(demoExpiresAt) < new Date()) {
    reply.status(403).send({
      error: {
        code: 'DEMO_EXPIRED',
        message: 'Your demo has expired. Please upgrade to continue.',
      },
    });
    return true;
  }
  return false;
}

export async function enforceDemoLimit(
  feature: DemoFeature,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const tenant = request.tenant;
  if (tenant.plan !== 'demo') return;
  if (rejectIfExpired(request, reply)) return;

  const used = await countEventsToday(tenant.id, FEATURE_EVENT_TYPES[feature]);
  const limits = tenant.demoLimits;
  const limitMap: Record<DemoFeature, { limit: number; label: string }> = {
    emails: { limit: limits.emailsPerDay, label: 'email generations' },
    researches: { limit: limits.researchesPerDay, label: 'prospect researches' },
    calls: { limit: limits.callsPerDay, label: 'call simulations' },
  };

  const { limit, label } = limitMap[feature];
  if (used >= limit) {
    reply.status(403).send({
      error: {
        code: 'DEMO_LIMIT_EXCEEDED',
        message: `Demo limit reached: ${limit} ${label} per day. Upgrade to continue.`,
        retryAfter: secondsUntilMidnight(),
      },
    });
  }
}

/**
 * Cap a demo tenant's daily token spend. Run before expensive AI calls (chat
 * turns, coach, campaign-chat, generate, research) so a single long call or a
 * burst can't run up an unbounded bill within the per-feature count limits.
 */
export async function enforceTokenBudget(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const tenant = request.tenant;
  if (tenant.plan !== 'demo') return;
  if (rejectIfExpired(request, reply)) return;

  const used = await sumTokensToday(tenant.id);
  const limit = tenant.demoLimits.tokensPerDay;
  if (used >= limit) {
    reply.status(403).send({
      error: {
        code: 'DEMO_LIMIT_EXCEEDED',
        message: `Demo limit reached: ${limit} AI tokens per day. Upgrade to continue.`,
        retryAfter: secondsUntilMidnight(),
      },
    });
  }
}

function secondsUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setUTCHours(24, 0, 0, 0);
  return Math.floor((midnight.getTime() - now.getTime()) / 1000);
}

// ─────────────────────────────────────────────────────────────────────────────
// Self-serve demo: the per-user, whole-of-life cap (db/migrations/0024)
// ─────────────────────────────────────────────────────────────────────────────
//
// A sibling of the two checks above rather than an extension of them, because
// they differ in every dimension that matters: window (UTC day vs life), scope
// (tenant vs user), which events count, and what the error means. Folding them
// together would make both illegible. Same file, because there should be exactly
// one place that answers "what stops a demo user".

/**
 * Which events spend a *user's* lifetime allowance.
 *
 * `calls` counts `call_started`, NOT `call_completed`. This is the one deliberate
 * divergence from FEATURE_EVENT_TYPES above and the reason this map exists
 * separately: `call_completed` is written by /ai/coach, which runs only when the
 * user opens the report afterwards. A demo user who simply closes the tab at the
 * end of every call would never spend anything. `call_started` is written by the
 * reservation (routes/ai/call-sessions.ts), so "3 calls" means three calls taken.
 */
export const USER_QUOTA_EVENT_TYPES: Record<DemoFeature, EventType[]> = {
  emails: ['email_generated', 'sequence_generated'],
  researches: ['signal_researched'],
  calls: ['call_started'],
};

const USER_QUOTA_LABELS: Record<DemoFeature, string> = {
  emails: 'email generations',
  researches: 'prospect researches',
  calls: 'call simulations',
};

/**
 * Whether this tenant is the self-serve demo.
 *
 * Keyed on a settings flag rather than `plan === 'demo'` (which would impose a
 * lifetime cap on the bespoke pilot tenants, which are sold and are not this) and
 * not on the tenant id (which would couple every enforcement point to a lookup).
 */
export function isSelfServeDemo(tenant: TenantContext): boolean {
  return tenant.settings.selfServeDemo === true;
}

/**
 * The allowance for one demo user: super-admin override, else the tenant's own
 * default, else the compiled-in floor.
 *
 * The last step is what makes this **fail closed**. `PATCH /tenants/:id` replaces
 * the settings JSON wholesale, so an admin editing the demo tenant without sending
 * the merged object deletes `demoUserQuota` — and an absent setting meaning
 * "unlimited" would unlock every demo user at once from one slip.
 *
 * Pure, so the precedence is unit-testable without a database.
 */
export function resolveUserQuota(
  override: Partial<DemoUserQuota> | null,
  tenantDefaults: Partial<DemoUserQuota> | undefined,
): DemoUserQuota {
  const pick = (key: keyof DemoUserQuota): number =>
    override?.[key] ?? tenantDefaults?.[key] ?? DEFAULT_DEMO_USER_QUOTA[key];

  return {
    calls: pick('calls'),
    emails: pick('emails'),
    researches: pick('researches'),
    tokens: pick('tokens'),
  };
}

/** Pure, so the boundary (`used === limit` is exhausted) is pinned by a test. */
export function quotaVerdict(used: number, limit: number): { exhausted: boolean; remaining: number } {
  return { exhausted: used >= limit, remaining: Math.max(0, limit - used) };
}

function sendQuotaExhausted(
  reply: FastifyReply,
  feature: DemoFeature | 'tokens',
  used: number,
  limit: number,
  label: string,
): void {
  reply.status(403).send({
    error: {
      code: 'DEMO_QUOTA_EXHAUSTED',
      message: `You have used all ${limit} ${label} included in the Neurobound demo.`,
      // No `retryAfter`: there is no later. The modal must never invite the user to
      // come back tomorrow for a quota that does not reset.
      feature,
      used,
      limit,
      remaining: 0,
    },
  });
}

/**
 * Cap one self-serve demo user's lifetime use of a feature. Inert everywhere else.
 *
 * Same calling convention as enforceDemoLimit: it sends the reply itself, so every
 * call site follows with `if (reply.sent) return;`.
 */
export async function enforceDemoUserQuota(
  feature: DemoFeature,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const tenant = request.tenant;
  if (!isSelfServeDemo(tenant)) return;

  const userId = request.user.id;
  const [override, used] = await Promise.all([
    getUserQuotaOverride(userId),
    countUserEventsLifetime(tenant.id, userId, USER_QUOTA_EVENT_TYPES[feature]),
  ]);

  const limit = resolveUserQuota(override, tenant.settings.demoUserQuota)[feature];
  // Not cached. A TTL cache on a quota is how an overrun happens.
  if (quotaVerdict(used, limit).exhausted) {
    sendQuotaExhausted(reply, feature, used, limit, USER_QUOTA_LABELS[feature]);
  }
}

/**
 * The token half of the same cap.
 *
 * Not optional on a shared tenant: `enforceTokenBudget` is tenant-daily, so
 * without a per-user ceiling one demo user exhausting it locks out every other
 * demo user until UTC midnight.
 */
export async function enforceDemoUserTokenBudget(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const tenant = request.tenant;
  if (!isSelfServeDemo(tenant)) return;

  const userId = request.user.id;
  const [override, used] = await Promise.all([
    getUserQuotaOverride(userId),
    sumUserTokensLifetime(tenant.id, userId),
  ]);

  const limit = resolveUserQuota(override, tenant.settings.demoUserQuota).tokens;
  if (quotaVerdict(used, limit).exhausted) {
    sendQuotaExhausted(reply, 'tokens', used, limit, 'AI tokens');
  }
}
