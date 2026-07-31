import { randomUUID } from 'node:crypto';
import { config } from '../../../config.js';
import { logger } from '../../../lib/logger.js';
import type { AiProviderAdapter, AiProviderCredentials, AiSpeechOptions, AiSpeechStreamEvent } from '../contracts.js';
import { AiProviderError } from '../contracts.js';
import { cartesiaWs, type CartesiaWsClient } from './cartesia-ws.js';

// Cartesia Sonic — Phase A REST(MP3) drop-in behind the `synthesizeSpeech` seam (plain `fetch` to
// POST /tts/bytes), plus the Phase C WS streaming variant `streamSpeech` (raw PCM frames over the
// persistent socket in cartesia-ws.ts — hand-rolled, no @cartesia/cartesia-js dependency).
//
// `options.instructions` is the provider-neutral opaque tone value built by the caller. For Cartesia it is
// a serialized `{ emotion, speed }` (see cartesiaSpeechConfig in ai-api.service.ts); OpenAI's free-text
// never reaches this adapter because the caller branches on provider before building instructions.

interface CartesiaGenerationConfig {
  emotion?: string;
  speed?: number;
}

function parseGenerationConfig(instructions: string | undefined): CartesiaGenerationConfig | undefined {
  if (!instructions) return undefined;
  try {
    const parsed = JSON.parse(instructions) as CartesiaGenerationConfig;
    if (parsed && (parsed.emotion !== undefined || parsed.speed !== undefined)) return parsed;
    return undefined;
  } catch {
    // A non-JSON value is not a Cartesia tone payload — synthesize without generation_config rather than fail.
    logger.warn('cartesia: ignoring non-JSON speech instructions');
    return undefined;
  }
}

function providerFailure(status: number | undefined, cause: unknown): AiProviderError {
  // Upstream 401/403 means the configured Cartesia key is invalid/insufficient — permanent until fixed, so
  // it must be distinguishable from a transient outage (mirrors the OpenAI adapter).
  if (status === 401 || status === 403) {
    return new AiProviderError('AI_PROVIDER_AUTH_FAILED', 'The AI provider rejected the configured API key.', 'cartesia', cause);
  }
  return new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The Cartesia request failed.', 'cartesia', cause);
}

// Fields shared by the REST body and the WS request frame. Keeping them in one place guarantees the
// two transports always speak with the same voice, language, and tone for a given persona.
function baseRequestFields(text: string, options: AiSpeechOptions) {
  // The caller resolves the persona→voiceId map (tts-voices.ts) and passes it as `voiceId`; the single
  // AI_CARTESIA_VOICE_ID stays the last-resort default for callers that don't (e.g. a direct probe).
  const voiceId = options.voiceId ?? config.AI_CARTESIA_VOICE_ID;
  if (!voiceId) {
    throw new AiProviderError('AI_PROVIDER_NOT_CONFIGURED', 'No Cartesia voice id is configured for TTS.', 'cartesia');
  }
  const generationConfig = parseGenerationConfig(options.instructions);
  return {
    model_id: options.model,
    transcript: text,
    voice: { mode: 'id', id: voiceId },
    language: options.language ?? config.AI_CARTESIA_LANGUAGE,
    ...(generationConfig ? { generation_config: generationConfig } : {}),
  };
}

export class CartesiaAdapter implements AiProviderAdapter {
  readonly id = 'cartesia' as const;
  readonly capabilities = new Set(['speech'] as const);

  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly wsClient: CartesiaWsClient = cartesiaWs,
  ) {}

  async synthesizeSpeech(credentials: AiProviderCredentials, text: string, options: AiSpeechOptions) {
    const base = baseRequestFields(text, options);
    let response: Response;
    try {
      response = await this.fetchImpl(`${config.AI_CARTESIA_BASE_URL}/tts/bytes`, {
        method: 'POST',
        headers: {
          'X-API-Key': credentials.apiKey,
          'Cartesia-Version': config.AI_CARTESIA_VERSION,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...base,
          output_format: {
            container: 'mp3',
            sample_rate: config.AI_CARTESIA_SAMPLE_RATE,
            bit_rate: config.AI_CARTESIA_BIT_RATE,
          },
        }),
      });
    } catch (error) {
      logger.error({ provider: 'cartesia', model: options.model, message: (error as Error)?.message }, 'cartesia request failed');
      throw providerFailure(undefined, error);
    }

    if (!response.ok || !response.body) {
      // Read the error body for the logs; the wrapped AiProviderError hides it from the UI.
      const detail = await response.text().catch(() => '');
      logger.error({ provider: 'cartesia', model: options.model, status: response.status, detail }, 'cartesia request failed');
      throw providerFailure(response.status, detail);
    }

    return { stream: response.body as unknown as NodeJS.ReadableStream, model: options.model, provider: this.id };
  }

  // Phase C: one WS context per utterance, sent whole (`continue: false` — per-sentence prosody, same
  // as the REST path). Output is raw PCM (s16le @ AI_CARTESIA_SAMPLE_RATE): the WS transport has no MP3
  // container, which is why the streaming route speaks `audio/pcm` and the frontend schedules Web Audio.
  async *streamSpeech(credentials: AiProviderCredentials, text: string, options: AiSpeechOptions): AsyncGenerator<AiSpeechStreamEvent> {
    const frame = {
      ...baseRequestFields(text, options),
      context_id: randomUUID(),
      continue: false,
      output_format: {
        container: 'raw',
        encoding: 'pcm_s16le',
        sample_rate: config.AI_CARTESIA_SAMPLE_RATE,
      },
      ...(config.AI_CARTESIA_MAX_BUFFER_DELAY_MS !== undefined
        ? { max_buffer_delay_ms: config.AI_CARTESIA_MAX_BUFFER_DELAY_MS }
        : {}),
    };
    yield* this.wsClient.streamContext(credentials.apiKey, frame);
  }
}
