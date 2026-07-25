// Agent Creator — Phase 1d: background scheduler.
//
// Drives the loop autonomously (replacing manual /agents/:id/run):
//   • send tick   — runs due leads for every active agent, per tenant.
//   • reply tick  — for poll-mode providers (SMTP/IMAP), polls each connected
//                   mailbox for new replies and routes them.
//
// Opt-in via AGENT_SCHEDULER_ENABLED (off by default so it only runs where
// intended). Single in-process interval; fine for the current single-gateway
// deployment. If the gateway is ever horizontally scaled, this needs a lock.

import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { resolveTenant } from '../plugins/tenant.plugin.js';
import { runDueLeads, type ExecutorAgent } from './sequence-executor.service.js';
import { buildExecutorDeps } from './agent-run.service.js';
import { getSteps } from './sequence-engine.service.js';
import { getAgentConfig } from './agent.service.js';
import { getSendingProvider } from './sending/index.js';
import { getMailboxCredentials, updateLastSeenUid } from './mailbox.service.js';
import { handleReply } from './reply-classifier.service.js';

const DUE_STATUSES = ['active', 'blocked_research', 'waiting'];

// One send tick: find (tenant, agent) pairs with due leads and run each.
export async function tickSends(): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('lead_sequence_state')
    .select('tenant_id, agent_id')
    .in('status', DUE_STATUSES);
  if (error) {
    logger.error({ err: error }, 'scheduler: due-lead scan failed');
    return 0;
  }

  // Distinct (tenant, agent) pairs.
  const pairs = new Map<string, { tenantId: string; agentId: string }>();
  for (const row of data ?? []) {
    const r = row as { tenant_id: string; agent_id: string };
    pairs.set(`${r.tenant_id}:${r.agent_id}`, { tenantId: r.tenant_id, agentId: r.agent_id });
  }

  let executed = 0;
  for (const { tenantId, agentId } of pairs.values()) {
    try {
      const resolved = await resolveTenant(tenantId);
      if (!('ctx' in resolved)) continue;
      const tenant = resolved.ctx;
      const cfg = await getAgentConfig(agentId, tenantId);
      if (!cfg) continue;
      const owner = await agentOwner(agentId, tenantId);
      if (!owner) continue;

      const agent: ExecutorAgent = {
        id: agentId,
        tenantId,
        sendAutonomy: cfg.sendAutonomy,
        cannotDo: cfg.cannotDo,
        mailingAddress: (tenant.settings as { mailingAddress?: string } | null)?.mailingAddress ?? null,
      };
      const steps = await getSteps(tenantId, agentId);
      const deps = buildExecutorDeps(tenant, owner, agentId);
      executed += await runDueLeads(tenantId, new Map([[agentId, agent]]), new Map([[agentId, steps]]), deps);
    } catch (err) {
      logger.error({ err, tenantId, agentId }, 'scheduler: agent tick failed');
    }
  }
  return executed;
}

// One reply tick: poll each active connected mailbox (poll-mode provider only).
export async function tickReplies(): Promise<number> {
  const provider = getSendingProvider();
  if (provider.replyMode !== 'poll' || !provider.pollReplies) return 0;

  const { data, error } = await supabaseAdmin
    .from('user_mailboxes')
    .select('user_id, tenant_id, last_seen_uid')
    .eq('is_active', true);
  if (error) {
    logger.error({ err: error }, 'scheduler: mailbox scan failed');
    return 0;
  }

  let handled = 0;
  for (const row of data ?? []) {
    const m = row as { user_id: string; tenant_id: string; last_seen_uid: number | null };
    try {
      const creds = await getMailboxCredentials(m.user_id, m.tenant_id);
      if (!creds) continue;
      const { replies, lastUid } = await provider.pollReplies(creds, m.last_seen_uid ?? undefined);
      for (const reply of replies) {
        await handleReply(reply);
        handled += 1;
      }
      if (typeof lastUid === 'number' && lastUid > (m.last_seen_uid ?? 0)) {
        await updateLastSeenUid(m.user_id, m.tenant_id, lastUid);
      }
    } catch (err) {
      logger.error({ err, userId: m.user_id }, 'scheduler: mailbox poll failed');
    }
  }
  return handled;
}

async function agentOwner(agentId: string, tenantId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from('campaigns')
    .select('user_id')
    .eq('id', agentId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  return (data as { user_id?: string } | null)?.user_id ?? null;
}

let timer: ReturnType<typeof setInterval> | null = null;

// Start the scheduler if enabled. Ticks run sequentially inside one interval so
// a slow tick can't overlap itself.
export function startAgentScheduler(): void {
  if (!config.AGENT_SCHEDULER_ENABLED) {
    logger.info('agent scheduler disabled (AGENT_SCHEDULER_ENABLED=false)');
    return;
  }
  if (timer) return;
  const intervalMs = config.AGENT_SCHEDULER_INTERVAL_MS;
  logger.info({ intervalMs }, 'agent scheduler started');

  let running = false;
  timer = setInterval(() => {
    if (running) return; // skip if the previous tick is still going
    running = true;
    void (async () => {
      try {
        const sent = await tickSends();
        const replies = await tickReplies();
        if (sent || replies) logger.info({ sent, replies }, 'agent scheduler tick');
      } finally {
        running = false;
      }
    })();
  }, intervalMs);
}

export function stopAgentScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
