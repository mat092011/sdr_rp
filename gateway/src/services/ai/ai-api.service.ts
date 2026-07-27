import { Readable } from 'node:stream';
import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';
import type {
  AiCapability, AiChatMessage, AiChatTool, AiMessage, AiProviderAdapter, AiProviderId, AiRealtimeOptions, AiSpeechOptions, AiTextOptions,
} from './contracts.js';
import { AiProviderError } from './contracts.js';
import { resolveProviderCredentials, invalidateProviderCredentials } from './credentials.js';
import { captureForCache, ttsCache, ttsCacheKey } from './tts-cache.js';
import { OpenAiAdapter } from './adapters/openai.adapter.js';
import { OpenAiCompatibleAdapter } from './adapters/openai-compatible.adapter.js';
import { CartesiaAdapter } from './adapters/cartesia.adapter.js';

const adapters = new Map<AiProviderId, AiProviderAdapter>([
  ['openai', new OpenAiAdapter()],
  ['openai-compatible', new OpenAiCompatibleAdapter()],
  ['cartesia', new CartesiaAdapter()],
]);

const capabilityProviders: Record<AiCapability, AiProviderId> = {
  text: config.AI_TEXT_PROVIDER,
  research: config.AI_RESEARCH_PROVIDER,
  transcription: config.AI_TRANSCRIPTION_PROVIDER,
  speech: config.AI_TTS_PROVIDER,
  realtime: config.AI_REALTIME_PROVIDER,
};

function adapterFor(capability: AiCapability, provider = capabilityProviders[capability]): AiProviderAdapter {
  const adapter = adapters.get(provider);
  if (!adapter || !adapter.capabilities.has(capability)) {
    throw new AiProviderError(
      'AI_CAPABILITY_UNSUPPORTED',
      `Provider "${provider}" does not support AI capability "${capability}".`,
      provider,
    );
  }
  return adapter;
}

for (const capability of Object.keys(capabilityProviders) as AiCapability[]) {
  adapterFor(capability);
}

// A 401/403 from the provider means the resolved key itself is bad — drop it from
// the credential cache so a replaced key is picked up on the next request instead of
// after the cache TTL, and attribute the tenant (adapter logs carry no tenant context).
function rethrowProviderFailure(tenantId: string, provider: AiProviderId, error: unknown): never {
  if (error instanceof AiProviderError) {
    const status = (error.cause as { status?: number } | undefined)?.status;
    if (status === 401 || status === 403) {
      logger.warn({ tenantId, provider, status }, 'AI provider rejected credentials — invalidating cached key');
      invalidateProviderCredentials(tenantId);
    }
  }
  throw error;
}

const MIN_AUDIO_BYTES = 1200;
const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;
const CJK_LANGS = new Set(['ja', 'ko', 'zh']);

export type TtsPersonality = 'skeptical' | 'friendly' | 'busy' | 'analytical' | 'champion';

// Exported for scripts/generate-fillers.ts: filler assets must be generated with the exact
// instruction strings the live TTS path uses, or their timbre drifts from the real replies.
export function ttsInstructions(personality?: TtsPersonality, difficulty?: number): string | undefined {
  if (!personality || !difficulty) return undefined;
  const tone: Record<TtsPersonality, string> = {
    skeptical: 'doubtful, measured, questioning', friendly: 'warm, open, conversational',
    busy: 'brisk, slightly distracted, getting to the point', analytical: 'precise, deliberate, data-focused',
    champion: 'engaged, enthusiastic, collaborative',
  };
  if (difficulty === 1) return `A receptive business contact on a phone call; ${tone[personality]}. Approachable and willing to engage.`;
  if (difficulty === 3) return `A pressed, hard-to-impress executive on a phone call; ${tone[personality]}. Clipped delivery, flat affect, occasionally impatient.`;
  return `A busy professional on a phone call; ${tone[personality]}. Neutral, professional tone.`;
}

// Cartesia's tone knob is a coarse `generation_config` ({emotion, speed}) — the 5-value emotion enum plus a
// 0.6–1.5× speed — not OpenAI's free-text `instructions`. Return it as an opaque JSON string the caller
// passes through as `instructions`; the Cartesia adapter parses it. Defaults are audition-tunable (Phase A
// gate) — persona expressiveness leans mainly on voiceId selection, per the plan (§7).
export function cartesiaSpeechConfig(personality?: TtsPersonality, difficulty?: number): string | undefined {
  if (!personality || !difficulty) return undefined;
  const emotion: Record<TtsPersonality, string> = {
    skeptical: 'neutral', friendly: 'content', busy: 'neutral', analytical: 'calm', champion: 'content',
  };
  // Difficulty 3 is clipped/impatient → slightly faster; difficulty 1 is receptive → slightly slower.
  const speed = difficulty === 3 ? 1.1 : difficulty === 1 ? 0.95 : 1.0;
  return JSON.stringify({ emotion: emotion[personality], speed });
}

export class AiApi {
  providerFor(capability: AiCapability): AiProviderId {
    return capabilityProviders[capability];
  }

  async isConfigured(tenantId: string, capability: AiCapability): Promise<boolean> {
    try {
      await resolveProviderCredentials(tenantId, capabilityProviders[capability]);
      return true;
    } catch (error) {
      if (error instanceof AiProviderError && error.code === 'AI_PROVIDER_NOT_CONFIGURED') return false;
      throw error;
    }
  }

  async generateText(tenantId: string, messages: AiMessage[], options: Partial<AiTextOptions> = {}) {
    return this.generateTextWithProvider(tenantId, capabilityProviders.text, messages, options);
  }

  async generateTextWithProvider(
    tenantId: string,
    provider: AiProviderId,
    messages: AiMessage[],
    options: Partial<AiTextOptions> = {},
  ) {
    const adapter = adapterFor('text', provider);
    try {
      return await adapter.generateText!(await resolveProviderCredentials(tenantId, provider), messages, {
        model: options.model ?? config.AI_DEFAULT_TEXT_MODEL,
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 2048,
        expectJson: options.expectJson ?? false,
        timeoutMs: options.timeoutMs,
        maxRetries: options.maxRetries,
      });
    } catch (error) {
      rethrowProviderFailure(tenantId, provider, error);
    }
  }

  async chatCompleteWithTools(
    tenantId: string,
    messages: AiChatMessage[],
    tools: AiChatTool[],
    options: Partial<AiTextOptions> = {},
  ) {
    const provider = capabilityProviders.text;
    const adapter = adapterFor('text', provider);
    if (!adapter.chatCompleteWithTools) {
      throw new AiProviderError('AI_CAPABILITY_UNSUPPORTED', `Provider "${provider}" does not support tool chat completions.`, provider);
    }
    try {
      return await adapter.chatCompleteWithTools(await resolveProviderCredentials(tenantId, provider), messages, tools, {
        model: options.model ?? config.AI_DEFAULT_TEXT_MODEL,
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 2048,
        expectJson: false,
      });
    } catch (error) {
      rethrowProviderFailure(tenantId, provider, error);
    }
  }

  async *streamText(tenantId: string, messages: AiMessage[], options: Partial<AiTextOptions> = {}) {
    const provider = capabilityProviders.text;
    const adapter = adapterFor('text', provider);
    try {
      yield* adapter.streamText!(await resolveProviderCredentials(tenantId, provider), messages, {
        model: options.model ?? config.AI_DEFAULT_TEXT_MODEL,
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 2048,
        expectJson: false,
        timeoutMs: options.timeoutMs,
        maxRetries: options.maxRetries,
      });
    } catch (error) {
      rethrowProviderFailure(tenantId, provider, error);
    }
  }

  async research(tenantId: string, systemPrompt: string, userPrompt: string, options: { maxTokens?: number } = {}) {
    const provider = capabilityProviders.research;
    const adapter = adapterFor('research', provider);
    return adapter.research!(await resolveProviderCredentials(tenantId, provider), systemPrompt, userPrompt, {
      model: config.AI_RESEARCH_MODEL,
      maxTokens: options.maxTokens,
    });
  }

  async transcribe(tenantId: string, audio: Buffer, filename: string, language?: string) {
    const provider = capabilityProviders.transcription;
    if (audio.length < MIN_AUDIO_BYTES) {
      return { text: '', model: config.AI_TRANSCRIPTION_MODEL, provider };
    }
    const adapter = adapterFor('transcription', provider);
    const result = await adapter.transcribe!(await resolveProviderCredentials(tenantId, provider), audio, filename, {
      model: config.AI_TRANSCRIPTION_MODEL,
      language,
    });
    if (language && !CJK_LANGS.has(language) && CJK_RE.test(result.text)) return { ...result, text: '' };
    return result;
  }

  async synthesizeSpeech(
    tenantId: string,
    text: string,
    voice: AiSpeechOptions['voice'] = 'nova',
    options: { personality?: TtsPersonality; difficulty?: number } = {},
  ) {
    const provider = capabilityProviders.speech;
    const adapter = adapterFor('speech', provider);
    const model = provider === 'cartesia' ? config.AI_CARTESIA_TTS_MODEL : config.AI_TTS_MODEL;
    // Provider-specific opaque tone value: OpenAI free-text vs Cartesia generation_config JSON.
    const instructions = provider === 'cartesia'
      ? cartesiaSpeechConfig(options.personality, options.difficulty)
      : ttsInstructions(options.personality, options.difficulty);

    // Include provider + output format so OpenAI/Cartesia audio (same text/voice) never collide in the cache.
    const key = ttsCacheKey(text, voice, instructions, model, provider, 'mp3');
    const cached = ttsCache.get(key);
    if (cached) {
      return { stream: Readable.from(cached), model, provider, cacheHit: true };
    }

    const result = await adapter.synthesizeSpeech!(await resolveProviderCredentials(tenantId, provider), text, {
      model,
      voice,
      instructions,
    });
    return {
      ...result,
      cacheHit: false,
      stream: captureForCache(result.stream, config.AI_TTS_CACHE_MAX_BYTES, (body) => ttsCache.set(key, body)),
    };
  }

  async createRealtimeSession(tenantId: string, options: Omit<AiRealtimeOptions, 'ttlSeconds' | 'transcriptionModel'>) {
    const provider = capabilityProviders.realtime;
    const adapter = adapterFor('realtime', provider);
    return adapter.createRealtimeSession!(await resolveProviderCredentials(tenantId, provider), {
      ...options,
      ttlSeconds: config.AI_REALTIME_SECRET_TTL_SECONDS,
      transcriptionModel: config.AI_TRANSCRIPTION_MODEL,
    });
  }

  invalidateTenant(tenantId: string): void {
    invalidateProviderCredentials(tenantId);
  }
}

export const aiApi = new AiApi();
