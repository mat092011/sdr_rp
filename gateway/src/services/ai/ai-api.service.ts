import { Readable } from 'node:stream';
import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';
import type {
  AiCapability, AiChatMessage, AiChatTool, AiMessage, AiProviderAdapter, AiProviderId, AiRealtimeOptions,
  AiSpeechStreamEvent, AiTextOptions, TtsVoice,
} from './contracts.js';
import { AiProviderError } from './contracts.js';
import { resolveProviderCredentials, invalidateProviderCredentials } from './credentials.js';
import { resolveTextModel } from './model-config.js';
import { bareModelId } from './model-parameters.js';
import { isOpenRouter } from './openrouter.js';
import { captureForCache, captureGeneratorForCache, ttsCache, ttsCacheKey } from './tts-cache.js';
import { isHdVoiceUnavailable, resolveCartesiaVoiceId, resolveOpenAiVoice } from './tts-voices.js';
import { OpenAiAdapter } from './adapters/openai.adapter.js';
import { OpenAiCompatibleAdapter } from './adapters/openai-compatible.adapter.js';
import { CartesiaAdapter } from './adapters/cartesia.adapter.js';
import { DeepgramAdapter } from './adapters/deepgram.adapter.js';
import { MockAdapter } from './adapters/mock.adapter.js';

// E13: Train's slot shares this instance deliberately. The adapter holds no per-provider state — it
// caches OpenAI clients per `baseURL:apiKey`, so two credentials on one instance get two clients.
const openAiCompatibleAdapter = new OpenAiCompatibleAdapter();

const adapters = new Map<AiProviderId, AiProviderAdapter>([
  ['openai', new OpenAiAdapter()],
  ['openai-compatible', openAiCompatibleAdapter],
  ['openai-compatible-train', openAiCompatibleAdapter],
  ['cartesia', new CartesiaAdapter()],
  ['deepgram', new DeepgramAdapter()],
  // Selectable only via AI_TEXT_PROVIDER=mock, which config.ts refuses in production.
  ['mock', new MockAdapter()],
]);

const capabilityProviders: Record<AiCapability, AiProviderId> = {
  text: config.AI_TEXT_PROVIDER,
  research: config.AI_RESEARCH_PROVIDER,
  transcription: config.AI_TRANSCRIPTION_PROVIDER,
  speech: config.AI_TTS_PROVIDER,
  realtime: config.AI_REALTIME_PROVIDER,
};

/**
 * E13: which credential slot the Train chat turn uses.
 *
 * Only diverts when the global text provider is already `openai-compatible`, because the Train slot is
 * itself a Compatible endpoint — that keeps `AI_TEXT_PROVIDER=mock` (the local loop) and any future
 * direct-`openai` global working untouched. When the slot holds no credential, credentials.ts falls
 * back to the shared `openai-compatible` row, so an unconfigured slot is a no-op.
 */
export function trainTextProvider(): AiProviderId {
  return capabilityProviders.text === 'openai-compatible' ? 'openai-compatible-train' : capabilityProviders.text;
}

/**
 * E13: warn when the Train model id does not match the shape its endpoint accepts.
 *
 * OpenRouter wants `<vendor>/<model>`; a direct OpenAI endpoint rejects the prefix outright. The two
 * settings live apart — a credential row in the database and `AI_TRAIN_MODEL` in env — so they can
 * drift, and the symptom is a 400 on every single Train turn with nothing pointing at the cause.
 *
 * Deliberately non-fatal: the request already fails on its own, and refusing to start would turn a
 * misconfiguration into an outage. This just makes one log line say what to change.
 */
export function trainModelMatchesEndpoint(baseUrl: string | undefined, model: string): boolean {
  return model.includes('/') === isOpenRouter(baseUrl);
}

function warnOnTrainModelMismatch(baseUrl: string | undefined, model: string): void {
  if (trainModelMatchesEndpoint(baseUrl, model)) return;
  const router = isOpenRouter(baseUrl);
  logger.error(
    {
      baseUrl,
      model,
      expected: router ? `a vendor-prefixed id, e.g. openai/${model}` : `a bare id, e.g. ${bareModelId(model)}`,
    },
    router
      ? 'AI_TRAIN_MODEL has no vendor prefix but the Train endpoint is OpenRouter — the provider will reject it'
      : 'AI_TRAIN_MODEL carries a vendor prefix but the Train endpoint is not OpenRouter — the provider will reject it',
  );
}

// The transcription model is provider-specific in the same way the TTS model is: AI_TRANSCRIPTION_MODEL
// names an OpenAI model and would be rejected by Deepgram outright. Kept as one function so the batch
// and streaming seams cannot disagree about which model served a turn.
function transcriptionModelFor(provider: AiProviderId): string {
  return provider === 'deepgram' ? config.AI_DEEPGRAM_STT_MODEL : config.AI_TRANSCRIPTION_MODEL;
}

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
  // Used by the filler-generation path (the train-eval skill's generate-assets.mjs posts `warmth`)
  // to bake warmth-reactive clips — live prospect-reply TTS keeps sending personality/difficulty.
  warmth?: number;
  // Optional named-voice override (OpenAI only; Cartesia resolves a UUID from gender/language).
  voice?: TtsVoice;
  // Phase E — the engine pinned on this call by admission control, overriding the globally configured
  // AI_TTS_PROVIDER for this request. Resolved server-side from the call session; it is never readable
  // from a request body, so a client cannot promote itself onto the HD engine past the cap.
  engine?: AiProviderId;
}

export type WarmthBucket = 'cold' | 'neutral' | 'warm';

// Shared warmth bucketing (mirrors the frontend warmthBucket in useFillerAudio.ts). 0–3.5 cold,
// 3.5–6.5 neutral, 6.5–10 warm.
export function warmthBucket(warmth: number): WarmthBucket {
  if (warmth < 3.5) return 'cold';
  if (warmth < 6.5) return 'neutral';
  return 'warm';
}

// The baked opener/filler packs (generated by the train-eval skill via /ai/tts) go through this
// same path, so their instruction strings — and timbre — match the live replies. Also exported
// for the warmth-tone unit test.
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

// Warmth-reactive tone for the filler bank (OpenAI free-text). The baked filler clips (generated by
// the train-eval skill via /ai/tts) go through this, matching what the live path produces for the
// same warmth. Also exported for the warmth-tone unit test.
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

// Phase C — result of `synthesizeSpeechStream`. `pcm` means Cartesia WS audio is flowing: the first
// chunk is already in hand (so ttsTtfbMs keeps its "time to first audio available" semantics) and the
// rest streams from `rest`. `mp3` is every whole-clip path: noHdVoice personas, non-streaming engines,
// the flag-off route branch, and the Standard-engine fallback after a pre-audio failure.
export type SpeechStreamResult =
  | {
      kind: 'pcm';
      sampleRate: number;
      firstChunk: Buffer;
      rest: AsyncGenerator<AiSpeechStreamEvent>;
      cancel: () => void;
      model: string;
      provider: AiProviderId;
      cacheHit?: boolean;
    }
  | {
      kind: 'mp3';
      stream: NodeJS.ReadableStream;
      model: string;
      provider: AiProviderId;
      cacheHit?: boolean;
      fellBack?: boolean;
      noHdVoice?: boolean;
    };

async function* noMoreEvents(): AsyncGenerator<AiSpeechStreamEvent> {}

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

  // The model an unpinned text call runs on, plus its OpenRouter routing. A caller that pins a model
  // — Train, via config.AI_TRAIN_MODEL — keeps it and picks up no routing, exactly as before the
  // runtime config existed. Everything else follows the super-admin's choice.
  private async textPlan(options: Partial<AiTextOptions>): Promise<{ model: string; routing?: AiTextOptions['routing'] }> {
    if (options.model) {
      return { model: options.model, ...(options.routing ? { routing: options.routing } : {}) };
    }
    const slot = await resolveTextModel();
    const routing = options.routing ?? slot.routing;
    return { model: slot.model, ...(routing ? { routing } : {}) };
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
      const credentials = await resolveProviderCredentials(tenantId, provider);
      const plan = await this.textPlan(options);
      if (provider === 'openai-compatible-train') warnOnTrainModelMismatch(credentials.baseUrl, plan.model);
      return await adapter.generateText!(credentials, messages, {
        ...plan,
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 2048,
        expectJson: options.expectJson ?? false,
        timeoutMs: options.timeoutMs,
        maxRetries: options.maxRetries,
        reasoningEffort: options.reasoningEffort,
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
        ...(await this.textPlan(options)),
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 2048,
        expectJson: false,
      });
    } catch (error) {
      rethrowProviderFailure(tenantId, provider, error);
    }
  }

  async *streamText(tenantId: string, messages: AiMessage[], options: Partial<AiTextOptions> = {}) {
    yield* this.streamTextWithProvider(tenantId, capabilityProviders.text, messages, options);
  }

  /**
   * E13: the streaming twin of `generateTextWithProvider`. That seam existed on the non-stream path
   * and was simply missing here, which is why the Train turn had no way to name its own credential.
   */
  async *streamTextWithProvider(
    tenantId: string,
    provider: AiProviderId,
    messages: AiMessage[],
    options: Partial<AiTextOptions> = {},
  ) {
    const adapter = adapterFor('text', provider);
    try {
      const credentials = await resolveProviderCredentials(tenantId, provider);
      const plan = await this.textPlan(options);
      if (provider === 'openai-compatible-train') warnOnTrainModelMismatch(credentials.baseUrl, plan.model);
      yield* adapter.streamText!(credentials, messages, {
        ...plan,
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 2048,
        expectJson: false,
        timeoutMs: options.timeoutMs,
        maxRetries: options.maxRetries,
        reasoningEffort: options.reasoningEffort,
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
    const model = transcriptionModelFor(provider);
    if (audio.length < MIN_AUDIO_BYTES) {
      return { text: '', model, provider };
    }
    const adapter = adapterFor('transcription', provider);
    const result = await adapter.transcribe!(await resolveProviderCredentials(tenantId, provider), audio, filename, {
      model,
      language,
      timeoutMs: config.AI_STT_TIMEOUT_MS,
    });
    if (language && !CJK_LANGS.has(language) && CJK_RE.test(result.text)) return { ...result, text: '' };
    return result;
  }

  /**
   * C6a — open a live transcription session on the active transcription provider.
   *
   * Feature-detected like `streamSpeech`: `transcription` stays one capability, and a provider with
   * no socket (OpenAI today) reports it here rather than at startup, so selecting it never breaks the
   * batch route. The caller owns the session lifecycle and must call `finish()` or `close()`.
   */
  async transcribeStream(tenantId: string, options: { language?: string; keyterms?: string[] } = {}) {
    const provider = capabilityProviders.transcription;
    const adapter = adapterFor('transcription', provider);
    if (!adapter.transcribeStream) {
      throw new AiProviderError(
        'AI_CAPABILITY_UNSUPPORTED',
        `Provider "${provider}" does not support streaming transcription.`,
        provider,
      );
    }
    const model = transcriptionModelFor(provider);
    const credentials = await resolveProviderCredentials(tenantId, provider);
    return {
      stream: adapter.transcribeStream(credentials, { model, language: options.language, keyterms: options.keyterms }),
      model,
      provider,
    };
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
    // A call pinned to the Standard engine by admission control (Phase E) passes `engine: 'openai'`; then
    // primary === the fallback, standardSpeechProvider() returns undefined, and both the noHdVoice branch
    // and the fallback branch correctly become no-ops.
    const primary = options.engine ?? capabilityProviders.speech;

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

  // Everything that determines the audio for a given provider × persona: the model, both voice shapes,
  // and the provider-specific opaque tone value. Shared by the whole-clip and streaming paths so the
  // two transports can never drift apart on voice or tone.
  private resolveSynthPlan(provider: AiProviderId, options: TtsSynthesisOptions) {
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

    return { model, voice, voiceId, instructions };
  }

  private async synthOnProvider(tenantId: string, provider: AiProviderId, text: string, options: TtsSynthesisOptions) {
    const adapter = adapterFor('speech', provider);
    const { model, voice, voiceId, instructions } = this.resolveSynthPlan(provider, options);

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

  // Phase C — streaming synthesis for /ai/tts/stream. Resolves only after the first audio is in hand:
  // a cache hit, the first Cartesia PCM chunk, or a complete whole-clip fallback stream. Every failure
  // *before* audio therefore lands here, funnels through the same Standard-engine fallback as
  // synthesizeSpeech, and the route never has to switch Content-Type mid-response.
  async synthesizeSpeechStream(
    tenantId: string,
    text: string,
    options: TtsSynthesisOptions = {},
  ): Promise<SpeechStreamResult> {
    const primary = options.engine ?? capabilityProviders.speech;
    const adapter = adapterFor('speech', primary);

    // A non-streaming engine (OpenAI) serves the route as a whole clip — synthesizeSpeech keeps its
    // own fallback/noHdVoice semantics, so this stays a thin delegation.
    if (!adapter.streamSpeech) {
      const result = await this.synthesizeSpeech(tenantId, text, options);
      return { kind: 'mp3', ...result };
    }

    // Same deliberate capability gap as synthesizeSpeech: no-HD-voice personas go straight to the
    // Standard engine, tagged noHdVoice (never fellBack).
    if (primary === 'cartesia' && isHdVoiceUnavailable(options.gender, options.language)) {
      const standard = this.standardSpeechProvider(primary);
      if (standard) {
        const result = await this.synthOnProvider(tenantId, standard, text, options);
        return { kind: 'mp3', ...result, noHdVoice: true };
      }
    }

    const { model, voice, voiceId, instructions } = this.resolveSynthPlan(primary, options);
    const sampleRate = config.AI_CARTESIA_SAMPLE_RATE;
    // Distinct from the mp3 tag so REST and WS audio for the same line never collide in the cache.
    const format = `pcm:${sampleRate}:${options.language ?? config.AI_CARTESIA_LANGUAGE}`;
    const key = ttsCacheKey(text, voiceId ?? voice, instructions, model, primary, format);
    const cached = ttsCache.get(key);
    if (cached) {
      return {
        kind: 'pcm', sampleRate, firstChunk: cached, rest: noMoreEvents(), cancel: () => {},
        model, provider: primary, cacheHit: true,
      };
    }

    try {
      const credentials = await resolveProviderCredentials(tenantId, primary);
      const source = adapter.streamSpeech(credentials, text, { model, voice, voiceId, language: options.language, instructions });
      const captured = captureGeneratorForCache(source, config.AI_TTS_CACHE_MAX_BYTES, (body) => ttsCache.set(key, body));
      const first = await captured.next();
      if (first.done || first.value.type !== 'chunk') {
        throw new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The provider returned no audio for the utterance.', primary);
      }
      return {
        kind: 'pcm', sampleRate, firstChunk: first.value.audio, rest: captured,
        // Early cancel (client gone / barge-in): closing the wrapper propagates return() to the
        // adapter generator, whose finally sends the Cartesia cancel frame.
        cancel: () => { void captured.return(undefined as never).catch(() => {}); },
        model, provider: primary, cacheHit: false,
      };
    } catch (error) {
      const fallback = this.standardSpeechProvider(primary);
      if (error instanceof AiProviderError && fallback) {
        logger.warn({ tenantId, primary, fallback, code: error.code }, 'TTS streaming primary failed — falling back');
        try {
          const result = await this.synthOnProvider(tenantId, fallback, text, options);
          return { kind: 'mp3', ...result, fellBack: true };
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

  /**
   * E8: checks a candidate key against the provider before it is stored, so a key that cannot work is
   * rejected in the admin UI instead of becoming a silent outage the fallback disguises as slowness.
   *
   * Returns `'rejected'` only when the provider definitively refuses the key. Anything else —
   * an adapter with no probe, a network blip, an endpoint that does not implement the probe — is
   * `'unverified'`, and the caller must still save: never block an admin on an unverifiable key.
   */
  async verifyCredentials(provider: AiProviderId, apiKey: string, baseUrl?: string): Promise<{
    outcome: 'ok' | 'rejected' | 'unverified';
    message?: string;
  }> {
    const adapter = adapters.get(provider);
    if (!adapter?.verifyCredentials) return { outcome: 'unverified' };
    try {
      await adapter.verifyCredentials({ apiKey, ...(baseUrl ? { baseUrl } : {}) });
      return { outcome: 'ok' };
    } catch (error) {
      if (error instanceof AiProviderError && error.code === 'AI_PROVIDER_AUTH_FAILED') {
        return { outcome: 'rejected', message: error.message };
      }
      logger.warn({ provider, code: (error as AiProviderError)?.code }, 'could not verify provider credential — saving anyway');
      return { outcome: 'unverified' };
    }
  }
}

export const aiApi = new AiApi();
