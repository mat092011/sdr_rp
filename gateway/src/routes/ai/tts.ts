import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';

// Shared with /ai/tts/stream (tts-stream.ts) — the two routes accept the identical request shape.
export const ttsRequestSchema = z.object({
  text: z.string().min(1).max(4096),
  // Optional named-voice override (OpenAI only). The concrete voice is otherwise resolved server-side
  // from { gender, language } — Cartesia UUID or OpenAI marin/cedar (Phase B/B+).
  voice: z.enum([
    'alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'onyx', 'nova', 'sage', 'shimmer', 'verse', 'marin', 'cedar',
  ]).optional(),
  personality: z.enum(['skeptical', 'friendly', 'busy', 'analytical', 'champion']).optional(),
  difficulty: z.number().int().min(1).max(3).optional(),
  // Warmth level (0–10) drives tone for filler generation, in place of personality/difficulty.
  warmth: z.number().min(0).max(10).optional(),
  language: z.string().default('en'),
  gender: z.enum(['female', 'male']).optional(),
});

export async function ttsRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/tts', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (request, reply) => {
    const body = ttsRequestSchema.parse(request.body);
    const { tenant, user } = request;

    const t0 = Date.now();
    const result = await aiApi.synthesizeSpeech(tenant.id, body.text, {
      personality: body.personality,
      difficulty: body.difficulty,
      warmth: body.warmth,
      gender: body.gender,
      language: body.language,
      voice: body.voice,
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
        gender: body.gender,
        language: body.language,
        ttsTtfbMs,
        model: result.model,
        personality: body.personality,
        difficulty: body.difficulty,
        cacheHit: result.cacheHit,
        ...(body.warmth !== undefined ? { warmth: body.warmth } : {}),
        ...('fellBack' in result && result.fellBack ? { fellBack: true } : {}),
        ...('noHdVoice' in result && result.noHdVoice ? { noHdVoice: true } : {}),
      },
    });

    reply.header('Content-Type', 'audio/mpeg');
    reply.header('Transfer-Encoding', 'chunked');
    return reply.send(result.stream);
  });
}
