import type { FastifyRequest, FastifyReply } from 'fastify';
import type { EventType } from '../types/index.js';
import { countEventsToday, sumTokensToday } from '../services/usage.service.js';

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
