import type { FastifyInstance } from 'fastify';
import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { AiProviderError } from '../../services/ai/contracts.js';
import type { AiTranscriptionStream } from '../../services/ai/contracts.js';

// C6a — the browser→gateway audio uplink (this is also how `F1` is executed).
//
// The rep's mic audio rides a WebSocket to the gateway, which relays it to Deepgram over a second
// socket and streams transcript events back. The provider key never leaves the gateway, which is why
// this is proxied rather than a browser-direct connection on an ephemeral key: docs/strategy/AGENTS.md
// §2 allows exactly one such exception (Realtime) and does not widen it.
//
// Auth is the ordinary one. @fastify/websocket runs the full hook chain on the *upgrade* request, so
// authPlugin/tenantPlugin have already resolved the Better Auth session cookie and attached
// request.user / request.tenant by the time the socket handler runs. There is no token in the browser
// and no second auth path.
//
// Gated by AI_STT_STREAMING_ENABLED + tenant `settings.features.streamingStt`, the same dual switch
// Phase C uses for streaming TTS. With either off this route refuses the socket and the client keeps
// today's MediaRecorder → POST /ai/transcribe path, unchanged.

// Rough duration estimate from container bytes, matching what routes/ai/transcribe.ts does with the
// batch blob so the two rows stay comparable in usage_events.
const BYTES_PER_SECOND = 16000;

interface StartFrame {
  type: 'start';
  language?: string;
}

function parseControlFrame(raw: Buffer): StartFrame | { type: 'stop' } | null {
  try {
    const parsed = JSON.parse(raw.toString('utf8')) as { type?: string; language?: string };
    if (parsed.type === 'start') return { type: 'start', language: parsed.language };
    if (parsed.type === 'stop') return { type: 'stop' };
    return null;
  } catch {
    return null;
  }
}

export async function transcribeStreamRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/ai/transcribe/stream',
    { websocket: true, preHandler: [requireTenantConsistency()] },
    (socket, request) => {
      const { tenant, user } = request;

      const send = (payload: Record<string, unknown>) => {
        try {
          socket.send(JSON.stringify(payload));
        } catch {
          // The client is gone; the close handler tears the session down.
        }
      };

      if (!config.AI_STT_STREAMING_ENABLED || tenant.settings.features?.streamingStt !== true) {
        send({ type: 'error', code: 'STT_STREAMING_DISABLED' });
        socket.close();
        return;
      }

      let session: AiTranscriptionStream | null = null;
      let model = '';
      let provider = '';
      let language: string | undefined;
      let audioBytes = 0;
      let startedAt = 0;
      let firstFinalMs: number | null = null;
      let tracked = false;

      // One usage row per session, on the way out. Written even when the provider failed, because a
      // session that spent audio and produced nothing is exactly the case worth seeing in telemetry.
      const trackOnce = async () => {
        if (tracked || startedAt === 0) return;
        tracked = true;
        await track({
          tenantId: tenant.id,
          userId: user.id,
          eventType: 'transcription',
          feature: 'train',
          aiProvider: provider,
          aiModel: model,
          metadata: {
            // C6: which source served the turn. Nothing recorded this before, which is why
            // measurements.md §1 has to label its own STT baseline "fallback path".
            sttSource: 'deepgram-stream',
            durationSeconds: Math.round(audioBytes / BYTES_PER_SECOND),
            audioBytes,
            sttMs: Date.now() - startedAt,
            // End of speech → transcript, the term that replaces the 1200 ms client silence
            // detector. This is the figure `P2-C6c` is acceptance-tested against.
            speechFinalMs: firstFinalMs,
            language,
          },
        });
      };

      const teardown = (closeSocket: boolean) => {
        session?.close();
        session = null;
        void trackOnce().catch((error: unknown) => {
          logger.error({ err: error }, 'transcribe-stream: usage tracking failed');
        });
        if (closeSocket) {
          try {
            socket.close();
          } catch {
            // Already closed.
          }
        }
      };

      const pump = async (events: AsyncGenerator<{ type: string; text?: string; speechFinal?: boolean }>) => {
        try {
          for await (const event of events) {
            if (event.type === 'interim') send({ type: 'interim', text: event.text });
            else if (event.type === 'final') {
              if (firstFinalMs === null) firstFinalMs = Date.now() - startedAt;
              send({ type: 'final', text: event.text, speechFinal: event.speechFinal === true });
            } else if (event.type === 'utteranceEnd') send({ type: 'utteranceEnd' });
          }
          send({ type: 'done' });
        } catch (error) {
          const code = error instanceof AiProviderError ? error.code : 'AI_PROVIDER_REQUEST_FAILED';
          logger.error({ err: error, tenantId: tenant.id }, 'transcribe-stream: provider session failed');
          send({ type: 'error', code });
        } finally {
          teardown(true);
        }
      };

      socket.on('message', (raw: Buffer, isBinary: boolean) => {
        // `ws` delivers text frames as Buffers too, so `isBinary` — not the JS type — is what tells
        // an audio chunk from a control frame.
        if (isBinary) {
          if (!session) return;
          audioBytes += raw.length;
          session.send(raw);
          return;
        }

        const frame = parseControlFrame(raw);
        if (!frame) return;
        if (frame.type === 'stop') {
          // Half-close rather than close: the provider still owes the last segment of the turn.
          session?.finish();
          return;
        }
        if (session) return; // A second `start` on a live session is a client bug; ignore it.

        language = frame.language;
        startedAt = Date.now();
        void aiApi
          .transcribeStream(tenant.id, { language })
          .then((opened) => {
            session = opened.stream;
            model = opened.model;
            provider = opened.provider;
            send({ type: 'ready' });
            void pump(opened.stream.events);
          })
          .catch((error: unknown) => {
            const code = error instanceof AiProviderError ? error.code : 'AI_PROVIDER_REQUEST_FAILED';
            logger.error({ err: error, tenantId: tenant.id }, 'transcribe-stream: could not open a provider session');
            send({ type: 'error', code });
            teardown(true);
          });
      });

      socket.on('close', () => teardown(false));
      socket.on('error', (error: unknown) => {
        logger.warn({ err: error, tenantId: tenant.id }, 'transcribe-stream: client socket error');
        teardown(false);
      });
    },
  );
}
