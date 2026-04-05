import type { FastifyRequest, FastifyReply } from 'fastify';
import { supabaseAdmin } from '../lib/supabase.js';

type DemoFeature = 'emails' | 'researches' | 'calls';

interface UsageDaily {
  emails_generated: number;
  signals_researched: number;
  calls_completed: number;
  tokens_in: number;
  tokens_out: number;
}

export async function enforceDemoLimit(
  feature: DemoFeature,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const tenant = request.tenant;

  if (tenant.plan !== 'demo') return;

  // Check if demo has expired
  if (tenant.demoExpiresAt) {
    const expiresAt = new Date(tenant.demoExpiresAt);
    if (expiresAt < new Date()) {
      reply.status(403).send({
        error: {
          code: 'DEMO_EXPIRED',
          message: 'Your demo has expired. Please upgrade to continue.',
        },
      });
      return;
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const { data: usage } = await supabaseAdmin
    .from('usage_daily')
    .select('emails_generated, signals_researched, calls_completed, tokens_in, tokens_out')
    .eq('tenant_id', tenant.id)
    .eq('date', today)
    .single<UsageDaily>();

  const limits = tenant.demoLimits;

  const limitsMap: Record<DemoFeature, { used: number; limit: number; label: string }> = {
    emails: {
      used: usage?.emails_generated ?? 0,
      limit: limits.emailsPerDay,
      label: 'email generations',
    },
    researches: {
      used: usage?.signals_researched ?? 0,
      limit: limits.researchesPerDay,
      label: 'prospect researches',
    },
    calls: {
      used: usage?.calls_completed ?? 0,
      limit: limits.callsPerDay,
      label: 'call simulations',
    },
  };

  const check = limitsMap[feature];
  if (check.used >= check.limit) {
    reply.status(403).send({
      error: {
        code: 'DEMO_LIMIT_EXCEEDED',
        message: `Demo limit reached: ${check.limit} ${check.label} per day. Upgrade to continue.`,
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
