import { PassThrough } from 'node:stream';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';
import { redactSecrets } from '../../lib/redact.js';
import { aiApi, type SpeechStreamResult } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { resolveSessionEngine } from '../../services/train/hd-channels.service.js';
import { ttsRequestSchema } from './tts.js';

// Phase C — streaming TTS. Same request contract as /ai/tts, but when the streaming pipeline is on
// (env kill switch + per-tenant `features.streamingTts`) and the HD engine can stream, the reply is
// raw PCM chunks (`audio/pcm;rate=…;encoding=pcm_s16le`) relayed from the Cartesia WebSocket as they
// are synthesized. Every whole-clip case — flag off, non-streaming engine, noHdVoice persona,
// pre-audio failure fallback — replies `audio/mpeg` instead; the client branches on Content-Type
// (CORS-safelisted, unlike a custom header). /ai/tts itself is untouched as the stable fallback path.

type TtsRequestBody = z.infer<typeof ttsRequestSchema>;

async function trackTts(
  request: FastifyRequest,
  body: TtsRequestBody,
  result: { provider: string; model: string; cacheHit?: boolean; fellBack?: boolean; noHdVoice?: boolean },
  ttsTtfbMs: number,
  transport: 'ws' | 'rest',
  clientAborted: boolean,
) {
  await track({
    tenantId: request.tenant.id,
    userId: request.user.id,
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
      transport,
      ...(body.warmth !== undefined ? { warmth: body.warmth } : {}),
      ...(result.fellBack ? { fellBack: true } : {}),
      ...(result.noHdVoice ? { noHdVoice: true } : {}),
      ...(clientAborted ? { clientAborted: true } : {}),
    },
  });
}

export async function ttsStreamRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/tts/stream', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (request, reply) => {
    const body = ttsRequestSchema.parse(request.body);
    const { tenant, user } = request;

    let clientGone = false;
    request.raw.on('close', () => {
      clientGone = true;
    });
    // First-audio latency is the whole point of this route — small PCM chunks must leave immediately.
    request.raw.socket?.setNoDelay?.(true);

    // Phase E — the engine pinned on this call, resolved server-side (memoised, so it costs no DB round
    // trip per sentence). A Standard-pinned call streams nothing: synthesizeSpeechStream sees an engine
    // with no streamSpeech and delegates to the whole-clip path, which the client already handles.
    const engine = await resolveSessionEngine(tenant.id, user.id, body.callSessionId);

    const synthOptions = {
      personality: body.personality,
      difficulty: body.difficulty,
      warmth: body.warmth,
      gender: body.gender,
      language: body.language,
      voice: body.voice,
      engine,
    };

    const streamingOn = config.AI_TTS_STREAMING_ENABLED && tenant.settings.features?.streamingTts === true;

    const t0 = Date.now();
    const result: SpeechStreamResult = streamingOn
      ? await aiApi.synthesizeSpeechStream(tenant.id, body.text, synthOptions)
      : { kind: 'mp3', ...(await aiApi.synthesizeSpeech(tenant.id, body.text, synthOptions)) };
    const ttsTtfbMs = Date.now() - t0;

    if (result.kind === 'mp3') {
      // Whole-clip reply — mirrors /ai/tts exactly (headers and track-before-send order).
      await trackTts(request, body, result, ttsTtfbMs, 'rest', clientGone);
      reply.header('Content-Type', 'audio/mpeg');
      reply.header('Transfer-Encoding', 'chunked');
      return reply.send(result.stream);
    }

    reply.header('Content-Type', `audio/pcm;rate=${result.sampleRate};encoding=pcm_s16le`);
    reply.header('Transfer-Encoding', 'chunked');
    reply.header('Cache-Control', 'no-store');
    reply.header('X-Accel-Buffering', 'no');
    const out = new PassThrough();
    void reply.send(out);

    let failed = false;
    try {
      out.write(result.firstChunk);
      for await (const event of result.rest) {
        if (clientGone) {
          result.cancel();
          break;
        }
        if (event.type !== 'chunk') continue;
        if (!out.write(event.audio)) {
          await new Promise<void>((resolve) => out.once('drain', resolve));
        }
      }
    } catch (error) {
      failed = true;
      logger.error(
        { tenantId: tenant.id, message: redactSecrets((error as Error)?.message ?? '') },
        'tts-stream: PCM relay failed mid-stream',
      );
      // Raw PCM has no end-of-stream marker: a clean end() after a failure would be indistinguishable
      // from a successful short utterance. Destroying the response socket makes the browser's reader
      // reject, which is the client's signal to apply its retry policy.
      reply.raw.destroy();
    } finally {
      if (!failed) out.end();
      // Unlike /ai/tts, tracking runs after the stream so the DB write never taxes time-to-first-audio.
      await trackTts(request, body, result, ttsTtfbMs, 'ws', clientGone);
    }
    return reply;
  });
}
