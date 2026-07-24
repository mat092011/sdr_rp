import type { FastifyInstance } from 'fastify';
import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';
import { getSendingProvider } from '../../services/sending/index.js';
import { handleReply } from '../../services/reply-classifier.service.js';

// Inbound reply webhook. Auth-exempt (see auth.plugin.ts: /webhooks/* carries no
// Supabase JWT) and instead gated by a shared secret. FAIL-CLOSED: if
// AGENT_WEBHOOK_SECRET is unset the endpoint is disabled (503), so it is inert
// until ops wire a real vendor. The provider parses its own webhook shape.
export async function replyWebhookRoutes(fastify: FastifyInstance) {
  fastify.post('/webhooks/replies', async (request, reply) => {
    if (!config.AGENT_WEBHOOK_SECRET) {
      return reply.status(503).send({ error: { code: 'WEBHOOK_DISABLED', message: 'Reply webhook is not configured' } });
    }
    const provided = request.headers['x-webhook-secret'];
    if (provided !== config.AGENT_WEBHOOK_SECRET) {
      return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Invalid webhook secret' } });
    }

    const provider = getSendingProvider();
    // Only push-mode providers ingest replies via webhook; poll-mode (SMTP/IMAP)
    // pulls them on the scheduler instead.
    if (provider.replyMode !== 'push' || !provider.parseReplyWebhook) {
      return reply.status(400).send({ error: { code: 'WEBHOOK_NOT_APPLICABLE', message: 'Active sending provider does not use reply webhooks' } });
    }
    const parsed = provider.parseReplyWebhook(request.body);
    try {
      const outcome = await handleReply(parsed);
      return reply.send({ ok: true, ...outcome });
    } catch (err) {
      logger.error({ err }, 'reply webhook handling failed');
      // Ack with 200 so vendors do not hammer retries on our internal errors.
      return reply.status(200).send({ ok: false });
    }
  });
}
