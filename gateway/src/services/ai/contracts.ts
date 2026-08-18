import type { OpenRouterRouting } from './openrouter.js';

// 'mock' answers text requests from a fixture instead of a network call, for the
// local end-to-end loop. config.ts refuses it when NODE_ENV=production, and it is
// never a valid value for AiCredentialProvider — no credential row can name it.
// 'openai-compatible-train' (E13) is a second *credential slot* on the same adapter, not a second
// vendor: ai-api.service.ts maps it to the same OpenAiCompatibleAdapter instance. It exists because
// the credential table is UNIQUE (tenant_id, provider), so Train cannot hold its own Compatible
// endpoint without its own provider value — and until it could, an experiment aimed at email
// generation silently re-engined live calls.
export type AiProviderId = 'openai' | 'openai-compatible' | 'openai-compatible-train' | 'cartesia' | 'deepgram' | 'mock';
/**
 * Providers a stored credential may name.
 *
 * Must stay in sync with the provider CHECK in
 * `db/migrations/0018_train_text_credentials.sql` and with
 * `AiCredentialProvider` in types/db.ts. 'mock' is excluded on purpose: it
 * authenticates against nothing, and a row naming it would be a credential the
 * database rejects.
 */
export type AiCredentialProviderId = Exclude<AiProviderId, 'mock'>;
export type AiCapability = 'text' | 'research' | 'transcription' | 'speech' | 'realtime';

export interface AiMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AiUsage {
  tokensIn: number;
  tokensOut: number;
  // USD the provider charged for this request. Only OpenRouter reports one; OpenAI direct, Cartesia
  // and mock leave it undefined, which is why `usage_events.cost_usd` is nullable.
  costUsd?: number;
  // M2: how many prompt tokens the provider served from its cache, and how many completion tokens it
  // spent on hidden reasoning. Undefined means the provider reported nothing — deliberately distinct
  // from a reported 0, exactly like costUsd. See services/ai/usage-details.ts.
  cachedTokensIn?: number;
  reasoningTokens?: number;
}

export interface AiTextResult extends AiUsage {
  content: string;
  model: string;
  provider: AiProviderId;
}

export interface AiToolCall {
  id: string;
  name: string;
  arguments: string;
}

export type AiChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: AiToolCall[] }
  | { role: 'tool'; content: string; toolCallId: string };

export interface AiChatTool {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface AiToolCompletionResult extends AiUsage {
  content: string | null;
  toolCalls: AiToolCall[] | null;
  model: string;
  provider: AiProviderId;
}

export interface AiTextOptions {
  model: string;
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
  // OpenRouter model-fallback / provider-sort preferences for this call. Ignored by every adapter
  // and by every endpoint that is not OpenRouter — see services/ai/openrouter.ts.
  routing?: OpenRouterRouting;
  // Per-request SDK overrides for callers that manage their own resilience (Train chat turn):
  // undefined keeps the SDK/client defaults for every other caller.
  timeoutMs?: number;
  maxRetries?: number;
  // C7: reasoning budget for this call. Opt-in — left undefined the request body is byte-identical to
  // before, so only the call site that sets it (the Train chat turn) changes behaviour. Adapters also
  // gate on usesReasoningEffort(), so a non-reasoning model never receives it.
  reasoningEffort?: 'none' | 'low' | 'medium' | 'high';
}

export type AiStreamEvent =
  | { type: 'token'; text: string }
  | ({ type: 'done'; model: string; provider: AiProviderId } & AiUsage);

export interface AiResearchOptions {
  model: string;
  maxTokens?: number;
}

export interface AiResearchSource { title: string; url: string }

export interface AiResearchResult extends AiTextResult {
  sources: AiResearchSource[];
  incomplete: boolean;
}

export interface AiTranscriptionOptions {
  model: string;
  language?: string;
  // E14 — hard ceiling on the prerecorded call. Both adapters awaited the provider indefinitely, so a
  // provider that accepted the request and then went quiet held the route open with no reply: the rep
  // saw a turn that never ended and the socket only died when something else closed it.
  timeoutMs?: number;
}

export interface AiTranscriptionResult {
  text: string;
  model: string;
  provider: AiProviderId;
}

// C6a — incremental transcription. `interim` is unstable and exists only to render live text;
// `final` is a settled segment. `speechFinal` is the one that matters: the provider's own
// endpointing has decided the rep stopped talking, which is what replaces the 1200 ms client
// silence detector (measurements.md §4.2). `utteranceEnd` is the noisy-room fallback — it fires from
// word timings when the audio VAD never hears silence, so it must not be treated as a transcript.
//
// `audioEndSec` is where this segment ends on the *audio* timeline, not the wall clock. Comparing the
// two is the only honest way to state "end of speech → transcript": wall-clock alone measures when
// the rep last paused, which is what the first live call's 5 256 ms reading actually was.
//
// `audioStartSec` is where the segment's **first word** begins — a word timing, deliberately not the
// segment's own start. It answers how much audio preceded the speech, which is how a clipped onset is
// told apart from a late one. Taking it from the segment instead returns 0 for the first segment of
// every session by definition, which is exactly the useless measurement shipped on 2026-08-18.
export type AiTranscriptEvent =
  | { type: 'interim'; text: string }
  | { type: 'final'; text: string; speechFinal: boolean; audioStartSec?: number; audioEndSec?: number }
  | { type: 'utteranceEnd' };

export interface AiTranscriptionStreamOptions {
  model: string;
  language?: string;
  // C6c — proper nouns to bias the recogniser towards: the persona's name, title and company, and the
  // product being pitched. Exactly the words a general model mangles, and they are already known
  // before the rep speaks. Plain terms only, no weights.
  keyterms?: string[];
  // Provider-side endpointing, in ms of trailing silence. C6c tunes these against a measured
  // false-cut rate; the config defaults are Deepgram's documented starting points.
  endpointingMs?: number;
  utteranceEndMs?: number;
}

// A live transcription session. `send` takes raw container bytes exactly as the browser produced
// them; `finish` half-closes so the provider flushes its last segment; `close` aborts. `events` is
// the pull-side of the socket and completes after the provider closes.
export interface AiTranscriptionStream {
  send(chunk: Buffer): void;
  finish(): void;
  close(): void;
  events: AsyncGenerator<AiTranscriptEvent>;
}

// Legacy 6 voices kept for back-compat; Phase B+ adds the current gpt-4o-mini-tts set (ash, ballad,
// coral, sage, verse) and the recommended-best pair `marin`/`cedar`. `voiceId` carries a provider-native
// voice reference (Cartesia UUID) that has no place in the OpenAI enum.
export type TtsVoice =
  | 'alloy' | 'ash' | 'ballad' | 'coral' | 'echo' | 'fable' | 'onyx' | 'nova' | 'sage' | 'shimmer' | 'verse'
  | 'marin' | 'cedar';

export interface AiSpeechOptions {
  model: string;
  voice: TtsVoice;
  voiceId?: string;
  // Per-call synthesis language (Phase B, de/ru/uk). OpenAI infers language from the text; Cartesia
  // takes it explicitly. Undefined keeps the provider/adapter default.
  language?: string;
  instructions?: string;
}

export interface AiSpeechResult {
  stream: NodeJS.ReadableStream;
  model: string;
  provider: AiProviderId;
  cacheHit?: boolean;
}

// Phase C — incremental speech synthesis (Cartesia WS raw PCM). Chunks are raw audio bytes in the
// format the adapter negotiated (pcm_s16le at AI_CARTESIA_SAMPLE_RATE); `done` closes the utterance.
export type AiSpeechStreamEvent =
  | { type: 'chunk'; audio: Buffer }
  | { type: 'done' };

export interface AiRealtimeOptions {
  model: string;
  instructions: string;
  voice: string;
  language: string;
  tools: unknown[];
  ttlSeconds: number;
  transcriptionModel: string;
  turnDetection?: { eagerness?: 'low' | 'medium' | 'high' | 'auto'; idleTimeoutMs?: number };
  noiseReduction?: 'near_field' | 'far_field';
  reasoningEffort?: 'low' | 'medium';
}

export interface AiRealtimeResult {
  clientSecret: string;
  expiresAt: string;
  model: string;
  provider: AiProviderId;
}

export interface AiProviderCredentials {
  apiKey: string;
  baseUrl?: string;
}

export interface AiProviderAdapter {
  readonly id: AiProviderId;
  readonly capabilities: ReadonlySet<AiCapability>;
  generateText?(credentials: AiProviderCredentials, messages: AiMessage[], options: AiTextOptions): Promise<AiTextResult>;
  chatCompleteWithTools?(credentials: AiProviderCredentials, messages: AiChatMessage[], tools: AiChatTool[], options: AiTextOptions): Promise<AiToolCompletionResult>;
  streamText?(credentials: AiProviderCredentials, messages: AiMessage[], options: AiTextOptions): AsyncGenerator<AiStreamEvent>;
  research?(credentials: AiProviderCredentials, systemPrompt: string, userPrompt: string, options: AiResearchOptions): Promise<AiResearchResult>;
  transcribe?(credentials: AiProviderCredentials, audio: Buffer, filename: string, options: AiTranscriptionOptions): Promise<AiTranscriptionResult>;
  // Optional streaming variant (C6a), feature-detected by the facade exactly like `streamSpeech`:
  // `transcription` stays one capability, and a provider without a socket keeps working on the
  // batch seam.
  transcribeStream?(credentials: AiProviderCredentials, options: AiTranscriptionStreamOptions): AiTranscriptionStream;
  synthesizeSpeech?(credentials: AiProviderCredentials, text: string, options: AiSpeechOptions): Promise<AiSpeechResult>;
  // Optional streaming variant (Phase C). Not a separate AiCapability: the facade feature-detects the
  // method and degrades to whole-clip `synthesizeSpeech` when absent, so `speech` stays one capability.
  streamSpeech?(credentials: AiProviderCredentials, text: string, options: AiSpeechOptions): AsyncGenerator<AiSpeechStreamEvent>;
  createRealtimeSession?(credentials: AiProviderCredentials, options: AiRealtimeOptions): Promise<AiRealtimeResult>;
  invalidate?(credentials: AiProviderCredentials): void;
  // E8: proves a candidate credential works *before* it is stored. Resolves when the provider accepts
  // the key; rejects with AI_PROVIDER_AUTH_FAILED when it definitively rejects it. Any other failure
  // means "could not verify" and must not block a save — see the admin Keys route.
  verifyCredentials?(credentials: AiProviderCredentials): Promise<void>;
}

export class AiProviderError extends Error {
  constructor(
    public readonly code: 'AI_PROVIDER_NOT_CONFIGURED' | 'AI_CAPABILITY_UNSUPPORTED' | 'AI_PROVIDER_REQUEST_FAILED' | 'AI_PROVIDER_AUTH_FAILED' | 'AI_PROVIDER_TIMEOUT',
    message: string,
    public readonly provider?: AiProviderId,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}
