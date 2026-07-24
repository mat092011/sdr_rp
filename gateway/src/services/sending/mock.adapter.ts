import { logger } from '../../lib/logger.js';
import type { InboundReply, OutboundEmail, SendResult, SendingProvider } from '../../types/index.js';

// Mock sending vendor: no external calls. Logs the send and returns a synthetic
// deterministic provider_message_id so the rest of the loop (persistence, reply
// matching, QA sampling) is fully exercisable without vendor credentials. Real
// Instantly/Smartlead adapters implement the same SendingProvider interface.
export const mockSendingProvider: SendingProvider = {
  name: 'mock',
  replyMode: 'push',

  async send(email: OutboundEmail): Promise<SendResult> {
    // Deterministic id (no Date.now/random) so tests and replays are stable.
    const providerMessageId = `mock-${email.agentId}-${email.leadKey ?? email.leadId ?? 'anon'}-${email.subject.length}`;
    logger.info(
      { agentId: email.agentId, leadKey: email.leadKey, subject: email.subject, providerMessageId },
      'mock sending provider: send (no external call)',
    );
    return { providerMessageId, status: 'sent' };
  },

  // Accepts a loose webhook shape: { message_id?, provider_message_id?, lead_key?, email?, text?, body? }.
  parseReplyWebhook(payload: unknown): InboundReply {
    const p = (payload ?? {}) as Record<string, unknown>;
    return {
      provider: 'mock',
      providerMessageId:
        (p.provider_message_id as string) ?? (p.message_id as string) ?? null,
      leadKey: (p.lead_key as string) ?? null,
      text: String(p.text ?? p.body ?? ''),
    };
  },
};
