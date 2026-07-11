import { config } from '../../config.js';
import type {
  AiCapability, AiChatMessage, AiChatTool, AiMessage, AiProviderAdapter, AiProviderId, AiRealtimeOptions, AiSpeechOptions, AiTextOptions,
} from './contracts.js';
import { AiProviderError } from './contracts.js';
import { resolveProviderCredentials, invalidateProviderCredentials } from './credentials.js';
import { OpenAiAdapter } from './adapters/openai.adapter.js';
import { OpenAiCompatibleAdapter } from './adapters/openai-compatible.adapter.js';

const adapters = new Map<AiProviderId, AiProviderAdapter>([
  ['openai', new OpenAiAdapter()],
  ['openai-compatible', new OpenAiCompatibleAdapter()],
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

const MIN_AUDIO_BYTES = 1200;
const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;
const CJK_LANGS = new Set(['ja', 'ko', 'zh']);

type TtsPersonality = 'skeptical' | 'friendly' | 'busy' | 'analytical' | 'champion';

function ttsInstructions(personality?: TtsPersonality, difficulty?: number): string | undefined {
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
    return adapter.generateText!(await resolveProviderCredentials(tenantId, provider), messages, {
      model: options.model ?? config.AI_DEFAULT_TEXT_MODEL,
      temperature: options.temperature ?? 0.7,
      maxTokens: options.maxTokens ?? 2048,
      expectJson: options.expectJson ?? false,
    });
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
    return adapter.chatCompleteWithTools(await resolveProviderCredentials(tenantId, provider), messages, tools, {
      model: options.model ?? config.AI_DEFAULT_TEXT_MODEL,
      temperature: options.temperature ?? 0.7,
      maxTokens: options.maxTokens ?? 2048,
      expectJson: false,
    });
  }

  async *streamText(tenantId: string, messages: AiMessage[], options: Partial<AiTextOptions> = {}) {
    const provider = capabilityProviders.text;
    const adapter = adapterFor('text', provider);
    yield* adapter.streamText!(await resolveProviderCredentials(tenantId, provider), messages, {
      model: options.model ?? config.AI_DEFAULT_TEXT_MODEL,
      temperature: options.temperature ?? 0.7,
      maxTokens: options.maxTokens ?? 2048,
      expectJson: false,
    });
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
    return adapter.synthesizeSpeech!(await resolveProviderCredentials(tenantId, provider), text, {
      model: config.AI_TTS_MODEL,
      voice,
      instructions: ttsInstructions(options.personality, options.difficulty),
    });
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
