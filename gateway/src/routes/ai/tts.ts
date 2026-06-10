import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { textToSpeech } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';

const schema = z.object({
  text: z.string().min(1).max(4096),
  voice: z.enum(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']).default('nova'),
});

export async function ttsRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/tts', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const t0 = Date.now();
    const audioStream = await textToSpeech(tenant.id, body.text, body.voice);
    const ttsTtfbMs = Date.now() - t0;

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'tts_generated',
      feature: 'train',
      metadata: { charCount: body.text.length, voice: body.voice, ttsTtfbMs },
    });

    reply.header('Content-Type', 'audio/mpeg');
    reply.header('Transfer-Encoding', 'chunked');
    return reply.send(audioStream);
  });
}
