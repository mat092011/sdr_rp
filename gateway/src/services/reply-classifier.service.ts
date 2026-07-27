// Agent Creator — Phase 1d: reply classification + routing.
//
// Sending outbound without a defined reply behaviour is worse than not sending.
// This detects, classifies, and ROUTES replies to a human. It deliberately does
// NOT draft or send autonomous conversational replies — that is a materially
// bigger capability for a later phase.
//
//   unsubscribe    -> suppress the lead immediately (compliance), auto
//   out_of_office  -> reschedule the pending step, auto
//   positive       -> pause the lead + escalate to a human (real-time)
//   objection      -> pause the lead + escalate to a human (real-time)
//   unclear        -> surface to the review feed, no automated state change

import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { logActivity } from './activity-log.service.js';
import { pauseForReply, reschedule, exitLead } from './sequence-engine.service.js';
import { suppress } from './compliance.service.js';
import type {
  InboundReply,
  LeadSequenceState,
  ReplyClassification,
  ReplyHandling,
} from '../types/index.js';

const RULES: Array<{ cls: ReplyClassification; terms: string[] }> = [
  // Order matters: check suppression + OOO first, then objection before
  // positive ("not interested" contains "interested").
  { cls: 'unsubscribe', terms: ['unsubscribe', 'opt out', 'opt-out', 'remove me', 'stop emailing', 'take me off'] },
  { cls: 'out_of_office', terms: ['out of office', 'ooo', 'on vacation', 'annual leave', 'parental leave', 'maternity leave', 'away until', 'be back on', 'currently away'] },
  { cls: 'objection', terms: ['not interested', 'no budget', 'already have', 'already use', 'too expensive', 'not a fit', 'not right now', 'no thanks', 'please stop pitching'] },
  { cls: 'positive', terms: ['interested', 'sounds good', "let's talk", 'lets talk', 'happy to chat', 'book a', 'send me', 'tell me more', 'keen', 'set up a call', 'calendar'] },
];

const OOO_RESCHEDULE_DAYS = 3;

interface OutboundRef {
  id: string;
  tenant_id: string;
  agent_id: string;
  lead_id: string | null;
  lead_key: string | null;
}

/**
 * Classify reply text. Pure and side-effect free (unit-tested). Falls through
 * to 'unclear' so ambiguous replies are surfaced rather than mishandled.
 */
export function classifyReply(text: string): ReplyClassification {
  const hay = text.toLowerCase();
  for (const rule of RULES) {
    if (rule.terms.some((t) => hay.includes(t))) return rule.cls;
  }
  return 'unclear';
}

/** The automated handling implied by a classification (pure). */
export function handlingFor(cls: ReplyClassification): ReplyHandling {
  switch (cls) {
    case 'unsubscribe':
      return 'suppressed';
    case 'out_of_office':
      return 'rescheduled';
    case 'positive':
    case 'objection':
      return 'escalated';
    default:
      return 'ignored';
  }
}

/**
 * Ingest one inbound reply: classify, persist the reply_event, and apply the
 * routing. Looks up the outbound it answers to find the lead/agent. Idempotency
 * and webhook auth are the caller's concern (route layer).
 */
export async function handleReply(reply: InboundReply): Promise<{ classification: ReplyClassification; handled: ReplyHandling }> {
  const classification = classifyReply(reply.text);
  const handled = handlingFor(classification);

  // Resolve the outbound this reply refers to (agent + lead context).
  let outbound: OutboundRef | null = null;
  if (reply.providerMessageId) {
    const { data } = await supabaseAdmin
      .from('outbound_messages')
      .select('id, tenant_id, agent_id, lead_id, lead_key')
      .eq('provider', reply.provider)
      .eq('provider_message_id', reply.providerMessageId)
      .maybeSingle();
    outbound = (data as OutboundRef | null) ?? null;
  }

  if (!outbound) {
    logger.warn({ provider: reply.provider, providerMessageId: reply.providerMessageId }, 'reply with no matching outbound; recording unlinked');
  }

  const tenantId = outbound?.tenant_id;
  const agentId = outbound?.agent_id ?? null;
  const leadKey = outbound?.lead_key ?? reply.leadKey ?? null;

  if (tenantId) {
    await supabaseAdmin.from('reply_events').insert({
      tenant_id: tenantId,
      agent_id: agentId,
      lead_key: leadKey,
      outbound_message_id: outbound?.id ?? null,
      provider: reply.provider,
      provider_message_id: reply.providerMessageId,
      classification,
      raw_text: reply.text,
      handled,
    });
  }

  // Find the active sequence state for this lead to route against. Scoped to
  // the tenant derived from the matched outbound (never cross-tenant).
  let state: LeadSequenceState | null = null;
  if (outbound?.tenant_id && outbound.agent_id && outbound.lead_id) {
    const { data } = await supabaseAdmin
      .from('lead_sequence_state')
      .select('*')
      .eq('tenant_id', outbound.tenant_id)
      .eq('agent_id', outbound.agent_id)
      .eq('lead_id', outbound.lead_id)
      .maybeSingle();
    state = data ? mapStateRow(data as Record<string, unknown>) : null;
  }

  // Compliance: an unsubscribe reply suppresses the person permanently, even if
  // we can't resolve their live sequence state.
  if (classification === 'unsubscribe' && tenantId && leadKey) {
    await suppress(tenantId, leadKey, 'reply_unsubscribe');
  }

  if (state) {
    if (classification === 'unsubscribe') {
      await exitLead(state, 'unsubscribed');
    } else if (classification === 'out_of_office') {
      await reschedule(state, OOO_RESCHEDULE_DAYS);
    } else if (classification === 'positive' || classification === 'objection') {
      await pauseForReply(state, `reply:${classification}`);
    }
  }

  if (tenantId) {
    await logActivity({
      tenantId,
      agentId,
      leadKey,
      activityType: 'reply_classified',
      payload: { classification, handled, outboundId: outbound?.id ?? null },
    });
  }

  return { classification, handled };
}

function mapStateRow(row: Record<string, unknown>): LeadSequenceState {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    agentId: row.agent_id as string,
    leadId: row.lead_id as string,
    leadKey: row.lead_key as string,
    currentStepOrder: (row.current_step_order as number | null) ?? null,
    status: row.status as LeadSequenceState['status'],
    nextRunAt: (row.next_run_at as string | null) ?? null,
    pauseReason: (row.pause_reason as string | null) ?? null,
    lastResearchRunId: (row.last_research_run_id as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}
