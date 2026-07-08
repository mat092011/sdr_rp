import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '../lib/supabase.js';
import { decrypt } from './encryption.js';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { createTtlCache } from '../lib/cache.js';
import type { AiProvider, AiResponse } from '../types/index.js';

// Keyed by `${tenantId}:${provider}`; holds decrypted API key — avoids repeated DB read + AES decrypt.
const apiKeyCache = createTtlCache<string, string>(5 * 60_000);
// Keyed by resolved API key string; holds a reusable SDK client instance.
const sdkClientCache = createTtlCache<string, OpenAI | Anthropic | GoogleGenerativeAI>(5 * 60_000);

/** OpenAI model used for TTS (`/ai/tts`). Single source of truth for code + usage metadata. */
export const TTS_MODEL = 'gpt-4o-mini-tts';

// ---- Resilience (Phase 2, E2): budgets, typed timeout error, provider fallback ----

// Generous on purpose — tune down from latency_stats once real p95s are known.
const AI_TOTAL_BUDGET_MS = 60_000;
// Streaming: if no first token within this window the turn is effectively hung.
const AI_TTFB_BUDGET_MS = 10_000;
// Research does live web search — needs more headroom than chat.
const RESEARCH_BUDGET_MS = 120_000;

/** Surfaced through the error-handler envelope as `{ code: 'AI_TIMEOUT' }` with HTTP 504. */
export class AiTimeoutError extends Error {
  readonly code = 'AI_TIMEOUT';
  readonly statusCode = 504;
  constructor(provider: string, stage: string, budgetMs: number) {
    super(`AI ${stage} timed out after ${budgetMs}ms (provider: ${provider})`);
    this.name = 'AiTimeoutError';
  }
}

function isRetryableAiError(err: unknown): boolean {
  if (err instanceof AiTimeoutError) return true;
  // SDK connection errors don't reliably set `.name` — use instanceof.
  if (err instanceof OpenAI.APIConnectionError) return true;
  if (err instanceof Anthropic.APIConnectionError) return true;
  const e = err as { status?: number; statusCode?: number; code?: string };
  const status = e.status ?? e.statusCode;
  if (typeof status === 'number' && status >= 500) return true;
  return ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN', 'ENOTFOUND'].includes(e.code ?? '');
}

/**
 * Run one AI call under a hard time budget. On expiry the shared AbortSignal cancels
 * the in-flight SDK request and a typed AiTimeoutError is thrown.
 * The `ai_timeout` log event is the turn-hang counter (P2-E2c) — count it in logs.
 */
async function withBudget<T>(
  provider: string,
  stage: string,
  budgetMs: number,
  fn: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), budgetMs);
  try {
    return await fn(controller.signal);
  } catch (err) {
    if (controller.signal.aborted) {
      logger.error({ event: 'ai_timeout', provider, stage, budgetMs }, 'AI call exceeded budget');
      throw new AiTimeoutError(provider, stage, budgetMs);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** First other provider for which a key (tenant or platform) resolves; null if none. */
async function pickFallbackProvider(tenantId: string, primary: AiProvider): Promise<AiProvider | null> {
  for (const candidate of ['openai', 'anthropic', 'gemini'] as const) {
    if (candidate === primary) continue;
    try {
      await resolveApiKey(tenantId, candidate);
      return candidate;
    } catch {
      // no key for this candidate — keep looking
    }
  }
  return null;
}

/**
 * Messages are assembled provider-specifically upstream (e.g. OpenAI gets a mid-array
 * system warmth note). When falling back cross-provider, demote every system message
 * after the first to a user message so non-OpenAI assembly doesn't silently drop them.
 */
function adaptMessagesForFallback(messages: ChatMessage[]): ChatMessage[] {
  let seenSystem = false;
  const demoted = messages.map((m) => {
    if (m.role !== 'system') return m;
    if (!seenSystem) {
      seenSystem = true;
      return m;
    }
    return { role: 'user' as const, content: m.content };
  });
  // Anthropic/Gemini require strictly alternating user/assistant turns — merge
  // any adjacent same-role messages the demotion may have produced.
  const merged: ChatMessage[] = [];
  for (const m of demoted) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === m.role && m.role !== 'system') {
      prev.content = `${prev.content}\n\n${m.content}`;
    } else {
      merged.push({ ...m });
    }
  }
  return merged;
}

/**
 * Bust cached decrypted keys + SDK clients for a tenant after its AI keys change,
 * so the next request picks up the new keys. Scoped to this tenant only.
 */
export function invalidateTenantAiCache(tenantId: string): void {
  for (const provider of ['openai', 'gemini', 'anthropic'] as const) {
    const cacheKey = `${tenantId}:${provider}`;
    const oldKey = apiKeyCache.get(cacheKey);
    if (oldKey) sdkClientCache.delete(oldKey);
    apiKeyCache.delete(cacheKey);
  }
}

interface TenantAiKeys {
  openai_key_enc: string | null;
  gemini_key_enc: string | null;
  anthropic_key_enc: string | null;
}

const DEFAULT_CHAT_MODELS: Record<AiProvider, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-sonnet-4-6',
  gemini: 'gemini-2.5-flash',
};

async function resolveApiKey(tenantId: string, provider: AiProvider): Promise<string> {
  const cacheKey = `${tenantId}:${provider}`;
  const cached = apiKeyCache.get(cacheKey);
  if (cached) return cached;

  const { data, error } = await supabaseAdmin
    .from('tenant_ai_keys')
    .select('openai_key_enc, gemini_key_enc, anthropic_key_enc')
    .eq('tenant_id', tenantId)
    .maybeSingle<TenantAiKeys>();

  if (error) {
    logger.error({ provider }, 'tenant_ai_keys lookup failed');
  }

  let tenantKey: string | null = null;
  if (data) {
    const encMap: Record<AiProvider, string | null> = {
      openai: data.openai_key_enc,
      gemini: data.gemini_key_enc,
      anthropic: data.anthropic_key_enc,
    };
    const enc = encMap[provider];
    if (enc) {
      try {
        tenantKey = decrypt(enc);
      } catch {
        logger.warn({ provider }, 'failed to decrypt tenant key, falling back to platform key');
      }
    } else {
      logger.warn({ provider }, 'tenant has no key for provider, falling back to platform key');
    }
  } else {
    logger.warn({ provider }, 'no tenant_ai_keys row, falling back to platform key');
  }

  if (tenantKey) {
    apiKeyCache.set(cacheKey, tenantKey);
    return tenantKey;
  }

  // Fall back to platform keys
  const fallbackMap: Record<AiProvider, string | undefined> = {
    openai: config.OPENAI_API_KEY,
    gemini: config.GEMINI_API_KEY,
    anthropic: config.ANTHROPIC_API_KEY,
  };

  const fallback = fallbackMap[provider];
  if (!fallback) {
    throw new Error(
      `No API key for provider "${provider}" on tenant "${tenantId}". ` +
      `Either set the ${provider.toUpperCase()}_API_KEY env var or configure a tenant key via the admin panel.`,
    );
  }
  // Cache platform key too — it's stable for the process lifetime.
  apiKeyCache.set(cacheKey, fallback);
  return fallback;
}

function getOpenAiClient(apiKey: string): OpenAI {
  const cached = sdkClientCache.get(apiKey);
  if (cached instanceof OpenAI) return cached;
  const client = new OpenAI({ apiKey });
  sdkClientCache.set(apiKey, client);
  return client;
}

function getGeminiClient(apiKey: string): GoogleGenerativeAI {
  const cached = sdkClientCache.get(apiKey);
  if (cached instanceof GoogleGenerativeAI) return cached;
  const client = new GoogleGenerativeAI(apiKey);
  sdkClientCache.set(apiKey, client);
  return client;
}

function getAnthropicClient(apiKey: string): Anthropic {
  const cached = sdkClientCache.get(apiKey);
  if (cached instanceof Anthropic) return cached;
  const client = new Anthropic({ apiKey });
  sdkClientCache.set(apiKey, client);
  return client;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

type ChatOptions = { temperature?: number; maxTokens?: number; expectJson?: boolean; model?: string };

/**
 * Chat completion with resilience (E2): hard time budget, and on a retryable
 * failure (timeout / 5xx / network) one attempt on a secondary provider whose
 * key resolves. Every fallback is logged (`ai_provider_fallback`) so an outage
 * of the primary is never masked silently.
 */
export async function chatComplete(
  tenantId: string,
  provider: AiProvider,
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<AiResponse> {
  try {
    return await withBudget(provider, 'chatComplete', AI_TOTAL_BUDGET_MS, (signal) =>
      chatCompleteOnce(tenantId, provider, messages, options, signal));
  } catch (err) {
    if (!isRetryableAiError(err)) throw err;
    const fallback = await pickFallbackProvider(tenantId, provider);
    if (!fallback) throw err;
    logger.warn(
      { event: 'ai_provider_fallback', from: provider, to: fallback, reason: (err as Error).message },
      'primary AI provider failed; retrying on fallback provider',
    );
    try {
      // options.model is a primary-provider model id — fallback uses its own default.
      return await withBudget(fallback, 'chatComplete(fallback)', AI_TOTAL_BUDGET_MS, (signal) =>
        chatCompleteOnce(tenantId, fallback, adaptMessagesForFallback(messages), { ...options, model: undefined }, signal));
    } catch (fallbackErr) {
      logger.error(
        { event: 'ai_fallback_failed', from: provider, to: fallback, reason: (fallbackErr as Error).message },
        'fallback AI provider also failed',
      );
      throw err; // surface the primary error — it describes the real outage
    }
  }
}

async function chatCompleteOnce(
  tenantId: string,
  provider: AiProvider,
  messages: ChatMessage[],
  options: ChatOptions,
  signal: AbortSignal,
): Promise<AiResponse> {
  const apiKey = await resolveApiKey(tenantId, provider);
  const { temperature = 0.7, maxTokens = 2048, expectJson = false } = options;
  const model = options.model ?? DEFAULT_CHAT_MODELS[provider];

  if (provider === 'openai') {
    const client = getOpenAiClient(apiKey);
    const response = await client.chat.completions.create({
      model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature,
      max_tokens: maxTokens,
      ...(expectJson ? { response_format: { type: 'json_object' as const } } : {}),
    }, { signal });
    const choice = response.choices[0];
    return {
      content: choice?.message?.content ?? '',
      tokensIn: response.usage?.prompt_tokens ?? 0,
      tokensOut: response.usage?.completion_tokens ?? 0,
      model: response.model,
    };
  }

  if (provider === 'anthropic') {
    const client = getAnthropicClient(apiKey);
    const systemMsg = messages.find((m) => m.role === 'system');
    const chatMessages = messages.filter((m) => m.role !== 'system');

    const anthropicMessages = chatMessages.map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));
    if (expectJson) {
      anthropicMessages.push({ role: 'assistant', content: '{' });
    }

    const response = await client.messages.create({
      model,
      max_tokens: maxTokens,
      system: systemMsg?.content,
      messages: anthropicMessages,
    }, { signal });

    const textBlock = response.content.find((b) => b.type === 'text');
    const rawText = textBlock?.type === 'text' ? textBlock.text : '';
    return {
      content: expectJson ? `{${rawText}` : rawText,
      tokensIn: response.usage.input_tokens,
      tokensOut: response.usage.output_tokens,
      model: response.model,
    };
  }

  if (provider === 'gemini') {
    const genAI = getGeminiClient(apiKey);
    const genModel = genAI.getGenerativeModel({
      model,
      ...(expectJson
        ? { generationConfig: { responseMimeType: 'application/json' } }
        : {}),
    });

    const systemMsg = messages.find((m) => m.role === 'system');
    const chatMessages = messages.filter((m) => m.role !== 'system');

    const history = chatMessages.slice(0, -1).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const lastMessage = chatMessages[chatMessages.length - 1];
    const prompt = systemMsg
      ? `${systemMsg.content}\n\n${lastMessage?.content ?? ''}`
      : (lastMessage?.content ?? '');

    const chat = genModel.startChat({ history });
    // OpenAI/Anthropic SDKs retry network/5xx internally (2×); the Gemini SDK does not —
    // add a single equivalent retry here so all providers have retry parity (E2).
    let result;
    try {
      result = await chat.sendMessage(prompt, { signal });
    } catch (err) {
      if (signal.aborted || !isRetryableAiError(err)) throw err;
      logger.warn({ event: 'ai_retry', provider: 'gemini' }, 'retrying gemini call after transient error');
      result = await chat.sendMessage(prompt, { signal });
    }
    const text = result.response.text();
    const usage = result.response.usageMetadata;

    return {
      content: text,
      tokensIn: usage?.promptTokenCount ?? 0,
      tokensOut: usage?.candidatesTokenCount ?? 0,
      model,
    };
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

export interface ResearchSource {
  title: string;
  url: string;
}

export interface ResearchResponse extends AiResponse {
  sources: ResearchSource[];
  /** True if OpenAI stopped on max_output_tokens — output JSON may be truncated. */
  incomplete: boolean;
}

// Pinned research model (web-search capable via Responses API).
const RESEARCH_MODEL = 'gpt-4o';

/**
 * Web-grounded research via OpenAI's Responses API + `web_search_preview` tool.
 * Always pinned to OpenAI (like transcribe/textToSpeech) regardless of the
 * tenant's configured chat provider, so we get a single search-capable code path.
 * Returns the model's text answer plus de-duplicated URL citations.
 */
export async function researchWithWebSearch(
  tenantId: string,
  systemPrompt: string,
  userPrompt: string,
  options: { maxTokens?: number } = {},
): Promise<ResearchResponse> {
  const apiKey = await resolveApiKey(tenantId, 'openai');
  const { maxTokens = 4096 } = options;
  const client = getOpenAiClient(apiKey);

  const response = await withBudget('openai', 'research', RESEARCH_BUDGET_MS, (signal) =>
    client.responses.create({
      model: RESEARCH_MODEL,
      tools: [{ type: 'web_search_preview' }],
      max_output_tokens: maxTokens,
      temperature: 0,
      instructions: systemPrompt,
      input: userPrompt,
    }, { signal }));

  // Collect URL citations from all output_text annotations, de-duplicated by URL.
  const sourceMap = new Map<string, ResearchSource>();
  for (const item of response.output ?? []) {
    if (item.type !== 'message') continue;
    for (const block of item.content) {
      if (block.type !== 'output_text') continue;
      for (const ann of block.annotations) {
        if (ann.type === 'url_citation' && !sourceMap.has(ann.url)) {
          sourceMap.set(ann.url, { title: ann.title || ann.url, url: ann.url });
        }
      }
    }
  }

  const sources = [...sourceMap.values()];
  logger.debug(
    { count: sources.length, sample: sources.slice(0, 3).map((s) => s.url) },
    'web_search citations collected',
  );

  return {
    content: response.output_text ?? '',
    sources,
    incomplete: response.status === 'incomplete',
    tokensIn: response.usage?.input_tokens ?? 0,
    tokensOut: response.usage?.output_tokens ?? 0,
    model: response.model,
  };
}

type StreamToken = { type: 'token'; text: string };
type StreamDone = { type: 'done'; tokensIn: number; tokensOut: number; model: string };
export type ChatStreamEvent = StreamToken | StreamDone;

/**
 * Streaming chat with resilience (E2): a TTFB budget (no first token in time = hung turn)
 * and an overall budget. No cross-provider fallback on the streaming path — per the phase-2
 * spec it fails the turn fast with a typed, retryable error instead of hanging.
 */
export async function* chatCompleteStream(
  tenantId: string,
  provider: AiProvider,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; model?: string } = {},
): AsyncGenerator<ChatStreamEvent> {
  const controller = new AbortController();
  let stage = 'stream-ttfb';
  let budget = AI_TTFB_BUDGET_MS;
  let ttfbTimer: NodeJS.Timeout | null = setTimeout(() => controller.abort(), AI_TTFB_BUDGET_MS);
  const totalTimer = setTimeout(() => {
    stage = 'stream-total';
    budget = AI_TOTAL_BUDGET_MS;
    controller.abort();
  }, AI_TOTAL_BUDGET_MS);

  try {
    for await (const event of chatCompleteStreamInner(tenantId, provider, messages, options, controller.signal)) {
      if (ttfbTimer) {
        clearTimeout(ttfbTimer);
        ttfbTimer = null;
      }
      yield event;
    }
  } catch (err) {
    if (controller.signal.aborted) {
      logger.error({ event: 'ai_timeout', provider, stage, budgetMs: budget }, 'AI stream exceeded budget');
      throw new AiTimeoutError(provider, stage, budget);
    }
    throw err;
  } finally {
    if (ttfbTimer) clearTimeout(ttfbTimer);
    clearTimeout(totalTimer);
  }
}

async function* chatCompleteStreamInner(
  tenantId: string,
  provider: AiProvider,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; model?: string },
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  const apiKey = await resolveApiKey(tenantId, provider);
  const { temperature = 0.7, maxTokens = 2048 } = options;
  const model = options.model ?? DEFAULT_CHAT_MODELS[provider];

  if (provider === 'openai') {
    const client = getOpenAiClient(apiKey);
    const stream = await client.chat.completions.create({
      model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature,
      max_tokens: maxTokens,
      stream: true,
      stream_options: { include_usage: true },
    }, { signal });

    let tokensIn = 0;
    let tokensOut = 0;
    let resolvedModel = model;

    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content ?? '';
      if (text) yield { type: 'token', text };
      if (chunk.usage) {
        tokensIn = chunk.usage.prompt_tokens;
        tokensOut = chunk.usage.completion_tokens;
      }
      if (chunk.model) resolvedModel = chunk.model;
    }

    yield { type: 'done', tokensIn, tokensOut, model: resolvedModel };
    return;
  }

  if (provider === 'anthropic') {
    const client = getAnthropicClient(apiKey);
    const systemMsg = messages.find((m) => m.role === 'system');
    const chatMessages = messages.filter((m) => m.role !== 'system');

    const stream = await client.messages.create({
      model,
      max_tokens: maxTokens,
      system: systemMsg?.content,
      messages: chatMessages.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      stream: true,
    }, { signal });

    let tokensIn = 0;
    let tokensOut = 0;
    let resolvedModel = model;

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield { type: 'token', text: event.delta.text };
      }
      if (event.type === 'message_start') {
        tokensIn = event.message.usage.input_tokens;
        resolvedModel = event.message.model;
      }
      if (event.type === 'message_delta') {
        tokensOut = event.usage.output_tokens;
      }
    }

    yield { type: 'done', tokensIn, tokensOut, model: resolvedModel };
    return;
  }

  if (provider === 'gemini') {
    const genAI = getGeminiClient(apiKey);
    const genModel = genAI.getGenerativeModel({ model });

    const systemMsg = messages.find((m) => m.role === 'system');
    const chatMessages = messages.filter((m) => m.role !== 'system');

    const history = chatMessages.slice(0, -1).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const lastMessage = chatMessages[chatMessages.length - 1];
    const prompt = systemMsg
      ? `${systemMsg.content}\n\n${lastMessage?.content ?? ''}`
      : (lastMessage?.content ?? '');

    const chat = genModel.startChat({ history });
    const result = await chat.sendMessageStream(prompt, { signal });

    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) yield { type: 'token', text };
    }

    const finalResponse = await result.response;
    const usage = finalResponse.usageMetadata;
    yield {
      type: 'done',
      tokensIn: usage?.promptTokenCount ?? 0,
      tokensOut: usage?.candidatesTokenCount ?? 0,
      model,
    };
    return;
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

// Below this, the clip is almost certainly silence/an empty container — Whisper would
// "hallucinate" a stock phrase from its training data (e.g. the Korean MBC News sign-off).
const MIN_AUDIO_BYTES = 1200;
// CJK / Hangul range — if the call language is Latin/Cyrillic but Whisper returns these,
// it's a hallucination, not speech.
const CJK_RE = /[぀-ヿ㐀-䶿一-鿿가-힯]/;
const CJK_LANGS = new Set(['ja', 'ko', 'zh']);

export async function transcribe(
  tenantId: string,
  audioBuffer: Buffer,
  filename: string,
  language?: string,
): Promise<{ text: string }> {
  // Don't even call Whisper on near-empty audio — it returns garbage on silence.
  if (audioBuffer.length < MIN_AUDIO_BYTES) return { text: '' };

  const apiKey = await resolveApiKey(tenantId, 'openai');
  const client = getOpenAiClient(apiKey);

  const file = new File([audioBuffer], filename, { type: 'audio/webm' });
  const response = await withBudget('openai', 'transcribe', AI_TOTAL_BUDGET_MS, (signal) =>
    client.audio.transcriptions.create({
      model: 'gpt-4o-mini-transcribe',
      file,
      // Language hint stops the model drifting into another language on quiet input.
      ...(language ? { language } : {}),
      temperature: 0,
    }, { signal }));

  const text = response.text ?? '';
  // Safety net: non-CJK call but CJK output → hallucination, drop it.
  if (language && !CJK_LANGS.has(language) && CJK_RE.test(text)) return { text: '' };

  return { text };
}

type TtsPersonality = 'skeptical' | 'friendly' | 'busy' | 'analytical' | 'champion';

function buildTtsInstructions(personality?: TtsPersonality, difficulty?: number): string | undefined {
  if (!personality || !difficulty) return undefined;

  const base: Record<TtsPersonality, string> = {
    skeptical: 'doubtful, measured, questioning',
    friendly: 'warm, open, conversational',
    busy: 'brisk, slightly distracted, getting to the point',
    analytical: 'precise, deliberate, data-focused',
    champion: 'engaged, enthusiastic, collaborative',
  };

  const tone = base[personality] ?? 'professional';

  if (difficulty === 1) {
    return `A receptive business contact on a phone call; ${tone}. Approachable and willing to engage.`;
  }
  if (difficulty === 3) {
    return `A pressed, hard-to-impress executive on a phone call; ${tone}. Clipped delivery, flat affect, occasionally impatient.`;
  }
  // difficulty 2 — realistic
  return `A busy professional on a phone call; ${tone}. Neutral, professional tone.`;
}

export async function textToSpeech(
  tenantId: string,
  text: string,
  voice: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer' = 'nova',
  options: { personality?: TtsPersonality; difficulty?: number } = {},
): Promise<NodeJS.ReadableStream> {
  const apiKey = await resolveApiKey(tenantId, 'openai');
  const client = getOpenAiClient(apiKey);

  const instructions = buildTtsInstructions(options.personality, options.difficulty);

  // Budget covers time-to-first-byte from the provider; the returned body then
  // streams to the client at its own pace (do not abort mid-playback).
  const response = await withBudget('openai', 'tts', AI_TOTAL_BUDGET_MS, (signal) =>
    client.audio.speech.create({
      model: TTS_MODEL,
      voice,
      input: text,
      response_format: 'mp3',
      ...(instructions ? { instructions } : {}),
    }, { signal }));

  return response.body as unknown as NodeJS.ReadableStream;
}
