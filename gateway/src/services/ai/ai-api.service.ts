import { Readable } from 'node:stream';
import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';
import type {
  AiCapability, AiChatMessage, AiChatTool, AiMessage, AiProviderAdapter, AiProviderId, AiRealtimeOptions, AiTextOptions, TtsVoice,
} from './contracts.js';
import { AiProviderError } from './contracts.js';
import { resolveProviderCredentials, invalidateProviderCredentials } from './credentials.js';
import { captureForCache, ttsCache, ttsCacheKey } from './tts-cache.js';
import { isHdVoiceUnavailable, resolveCartesiaVoiceId, resolveOpenAiVoice } from './tts-voices.js';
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

export interface TtsSynthesisOptions {
  personality?: TtsPersonality;
  difficulty?: number;
  gender?: string;
  language?: string;
  // When set (0–10), tone is derived from the live warmth level instead of personality/difficulty.
  // Used only by the filler generator (scripts/generate-fillers.ts) to bake warmth-reactive clips —
  // live prospect-reply TTS keeps sending personality/difficulty.
  warmth?: number;
  // Optional named-voice override (OpenAI only; Cartesia resolves a UUID from gender/language).
  voice?: TtsVoice;
}

export type WarmthBucket = 'cold' | 'neutral' | 'warm';

// Shared warmth bucketing (mirrors the frontend warmthBucket in useFillerAudio.ts). 0–3.5 cold,
// 3.5–6.5 neutral, 6.5–10 warm.
export function warmthBucket(warmth: number): WarmthBucket {
  if (warmth < 3.5) return 'cold';
  if (warmth < 6.5) return 'neutral';
  return 'warm';
}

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

// Warmth-reactive tone for the filler bank (OpenAI free-text). Exported for scripts/generate-fillers.ts so
// baked clips match what the live path would produce for the same warmth.
export function warmthInstructions(warmth: number): string {
  switch (warmthBucket(warmth)) {
    case 'cold':
      return 'A cold, guarded prospect on a phone call: curt, flat affect, minimal warmth, slightly impatient.';
    case 'warm':
      return 'A warm, engaged prospect on a phone call: friendly, receptive, willing to chat.';
    default:
      return 'A neutral, businesslike prospect on a phone call: even, professional tone.';
  }
}

// Warmth-reactive tone for Cartesia (generation_config JSON, same shape as cartesiaSpeechConfig). Uses only
// emotion values already exercised by the persona path (neutral/content) to stay within the valid enum.
export function cartesiaWarmthConfig(warmth: number): string {
  switch (warmthBucket(warmth)) {
    case 'cold':
      return JSON.stringify({ emotion: 'neutral', speed: 1.1 });
    case 'warm':
      return JSON.stringify({ emotion: 'content', speed: 0.95 });
    default:
      return JSON.stringify({ emotion: 'neutral', speed: 1.0 });
  }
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

  // Synthesize on the active TTS provider, with an automatic fallback to AI_TTS_FALLBACK_PROVIDER
  // (OpenAI "Standard audio") on any AiProviderError — a Cartesia outage/auth failure degrades to a
  // slightly lower-quality voice instead of a dead call (plan §5 Phase B, "more stable"). Only the
  // voice-neutral text crosses providers; tone/voice are rebuilt for the fallback engine.
  async synthesizeSpeech(
    tenantId: string,
    text: string,
    options: TtsSynthesisOptions = {},
  ) {
    const primary = capabilityProviders.speech;

    // Deliberate capability gap, checked before the attempt: some personas have no HD voice at all
    // (AI_CARTESIA_UNSUPPORTED_PERSONAS — Cartesia ships no female ru/uk). Route them to the Standard
    // engine directly. Going through the error path instead would work, but it would log a warning and
    // set `fellBack` on every such turn, making a permanent config fact indistinguishable from an
    // outage — so `noHdVoice` is a separate flag.
    if (primary === 'cartesia' && isHdVoiceUnavailable(options.gender, options.language)) {
      const standard = this.standardSpeechProvider(primary);
      if (standard) {
        const result = await this.synthOnProvider(tenantId, standard, text, options);
        return { ...result, noHdVoice: true };
      }
    }

    try {
      return await this.synthOnProvider(tenantId, primary, text, options);
    } catch (error) {
      const fallback = this.standardSpeechProvider(primary);
      if (error instanceof AiProviderError && fallback) {
        logger.warn({ tenantId, primary, fallback, code: error.code }, 'TTS primary failed — falling back');
        try {
          const result = await this.synthOnProvider(tenantId, fallback, text, options);
          return { ...result, fellBack: true };
        } catch (fallbackError) {
          logger.error(
            { tenantId, fallback, message: (fallbackError as Error)?.message },
            'TTS fallback also failed — surfacing the original primary error',
          );
          throw error;
        }
      }
      throw error;
    }
  }

  // The Standard-audio engine to use instead of `primary`, or undefined when there is no usable one
  // (unset, same as primary, or lacking the speech capability). Shared by both routes off HD: the
  // deliberate no-HD-voice case and the on-failure fallback.
  private standardSpeechProvider(primary: AiProviderId): AiProviderId | undefined {
    const fallback = config.AI_TTS_FALLBACK_PROVIDER;
    if (!fallback || fallback === primary) return undefined;
    return adapters.get(fallback)?.capabilities.has('speech') ? fallback : undefined;
  }

  private async synthOnProvider(tenantId: string, provider: AiProviderId, text: string, options: TtsSynthesisOptions) {
    const adapter = adapterFor('speech', provider);
    const model = provider === 'cartesia' ? config.AI_CARTESIA_TTS_MODEL : config.AI_TTS_MODEL;

    // Resolve the concrete voice per engine from the persona {gender, language}: Cartesia uses a UUID
    // voiceId (the adapter ignores `voice`); OpenAI uses a named gender voice (marin/cedar), overridable.
    const voice: TtsVoice = options.voice ?? resolveOpenAiVoice(options.gender);
    const voiceId = provider === 'cartesia' ? resolveCartesiaVoiceId(options.gender, options.language) : undefined;

    // Provider-specific opaque tone value: OpenAI free-text vs Cartesia generation_config JSON. When a
    // warmth level is supplied (filler generation), tone comes from warmth instead of personality/difficulty.
    const instructions = options.warmth !== undefined
      ? (provider === 'cartesia' ? cartesiaWarmthConfig(options.warmth) : warmthInstructions(options.warmth))
      : (provider === 'cartesia'
          ? cartesiaSpeechConfig(options.personality, options.difficulty)
          : ttsInstructions(options.personality, options.difficulty));

    // Cache key spans everything that changes the audio. `format` folds language in for Cartesia (which
    // synthesizes per-language for the same text); OpenAI infers language from the text, so its key omits it.
    // The Cartesia voiceId (not the nominal `voice`) is the real voice identity for the key.
    const cacheVoice = voiceId ?? voice;
    const format = provider === 'cartesia' ? `mp3:${options.language ?? config.AI_CARTESIA_LANGUAGE}` : 'mp3';
    const key = ttsCacheKey(text, cacheVoice, instructions, model, provider, format);
    const cached = ttsCache.get(key);
    if (cached) {
      return { stream: Readable.from(cached), model, provider, cacheHit: true };
    }

    const result = await adapter.synthesizeSpeech!(await resolveProviderCredentials(tenantId, provider), text, {
      model,
      voice,
      voiceId,
      language: options.language,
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
