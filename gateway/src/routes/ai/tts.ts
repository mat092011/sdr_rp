import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';

const schema = z.object({
  text: z.string().min(1).max(4096),
  voice: z.enum(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']).default('nova'),
  personality: z.enum(['skeptical', 'friendly', 'busy', 'analytical', 'champion']).optional(),
  difficulty: z.number().int().min(1).max(3).optional(),
});

export async function ttsRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/tts', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (request, reply) => {
    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const t0 = Date.now();
    const result = await aiApi.synthesizeSpeech(tenant.id, body.text, body.voice, {
      personality: body.personality,
      difficulty: body.difficulty,
    });
    const ttsTtfbMs = Date.now() - t0;

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'tts_generated',
      feature: 'train',
      aiProvider: result.provider,
      aiModel: result.model,
      metadata: {
        charCount: body.text.length,
        voice: body.voice,
        ttsTtfbMs,
        model: result.model,
        personality: body.personality,
        difficulty: body.difficulty,
        cacheHit: result.cacheHit,
      },
    });

    reply.header('Content-Type', 'audio/mpeg');
    reply.header('Transfer-Encoding', 'chunked');
    return reply.send(result.stream);
  });
}
