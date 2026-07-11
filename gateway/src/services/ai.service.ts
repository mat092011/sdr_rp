import { lookup } from 'node:dns/promises';
import net from 'node:net';
import OpenAI from 'openai';
import { supabaseAdmin } from '../lib/supabase.js';
import { decrypt } from './encryption.js';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { createTtlCache } from '../lib/cache.js';
import type { AiResponse } from '../types/index.js';

const OFFICIAL_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const apiKeyCache = createTtlCache<string, string>(5 * 60_000);
const chatConfigCache = createTtlCache<string, ChatConnection>(5 * 60_000);
const sdkClientCache = createTtlCache<string, OpenAI>(5 * 60_000);

export const TTS_MODEL = config.TTS_MODEL;
const RESEARCH_MODEL = config.RESEARCH_MODEL;

interface TenantAiKeys {
  openai_key_enc?: string | null;
  chat_base_url?: string | null;
  chat_api_key_enc?: string | null;
}

interface ChatConnection {
  baseURL: string;
  apiKey: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export function invalidateTenantAiCache(tenantId: string): void {
  const officialCacheKey = `${tenantId}:official`;
  const officialKey = apiKeyCache.get(officialCacheKey);
  if (officialKey) sdkClientCache.delete(`official:${officialKey}`);
  apiKeyCache.delete(officialCacheKey);

  const chatConnection = chatConfigCache.get(tenantId);
  if (chatConnection) sdkClientCache.delete(`chat:${chatConnection.baseURL}:${chatConnection.apiKey}`);
  chatConfigCache.delete(tenantId);
}

function normalizeBaseUrl(rawUrl: string): string {
  const url = new URL(rawUrl);
  return url.toString().replace(/\/$/, '');
}

function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const octets = ip.split('.').map(Number);
    const a = octets[0] ?? -1;
    const b = octets[1] ?? -1;
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    return normalized === '::1' || normalized === '::' || normalized.startsWith('fe80:') ||
      normalized.startsWith('fc') || normalized.startsWith('fd');
  }
  return true;
}

/** Validate a tenant-controlled compatible endpoint before saving or using it. */
export async function validateCompatibleBaseUrl(rawUrl: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Compatible endpoint must be a valid HTTPS URL');
  }

  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) {
    throw new Error('Compatible endpoint must be a public HTTPS URL without credentials');
  }

  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) {
    throw new Error('Compatible endpoint must not target localhost');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Compatible endpoint must not target a private address');
  } else {
    try {
      const records = await lookup(host, { all: true, verbatim: true });
      if (records.length === 0 || records.some((record) => isPrivateIp(record.address))) {
        throw new Error('Compatible endpoint must resolve only to public addresses');
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Compatible endpoint')) throw err;
      throw new Error('Compatible endpoint host could not be resolved');
    }
  }

  return normalizeBaseUrl(url.toString());
}

async function getTenantKeys(tenantId: string): Promise<TenantAiKeys> {
  // Select all columns so a gateway deployment remains compatible with the
  // pre-migration schema until the manual production migration is applied.
  const { data, error } = await supabaseAdmin
    .from('tenant_ai_keys')
    .select('*')
    .eq('tenant_id', tenantId)
    .maybeSingle<TenantAiKeys>();
  if (error) logger.error({ err: error }, 'tenant_ai_keys lookup failed');
  return data ?? {};
}

function decryptOptional(value: string | null | undefined, label: string): string | null {
  if (!value) return null;
  try {
    return decrypt(value);
  } catch {
    logger.warn({ label }, 'failed to decrypt tenant AI key');
    return null;
  }
}

export async function resolveOfficialApiKey(tenantId: string): Promise<string> {
  const cacheKey = `${tenantId}:official`;
  const cached = apiKeyCache.get(cacheKey);
  if (cached) return cached;

  const keys = await getTenantKeys(tenantId);
  const tenantKey = decryptOptional(keys.openai_key_enc, 'official_openai');
  const apiKey = tenantKey ?? config.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(`No official OpenAI API key is configured for tenant "${tenantId}".`);
  }
  apiKeyCache.set(cacheKey, apiKey);
  return apiKey;
}

export interface RealtimeClientSecretConfig {
  model: string;
  instructions: string;
  voice: string;
  language: string;
  tools: unknown[];
}

export interface RealtimeClientSecret {
  clientSecret: string;
  expiresAt: string;
}

/** Mint a browser-scoped Realtime secret without exposing the official key. */
export async function createRealtimeClientSecret(
  tenantId: string,
  sessionConfig: RealtimeClientSecretConfig,
): Promise<RealtimeClientSecret> {
  const response = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await resolveOfficialApiKey(tenantId)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      expires_after: { anchor: 'created_at', seconds: config.REALTIME_SECRET_TTL_SECONDS },
      session: {
        type: 'realtime',
        model: sessionConfig.model,
        instructions: sessionConfig.instructions,
        tools: sessionConfig.tools,
        tool_choice: 'auto',
        audio: {
          output: { voice: sessionConfig.voice },
          input: {
            transcription: { model: config.TRANSCRIPTION_MODEL, language: sessionConfig.language },
            turn_detection: { type: 'semantic_vad', interrupt_response: true },
          },
        },
      },
    }),
  });
  if (!response.ok) {
    logger.error({ statusCode: response.status }, 'OpenAI Realtime client secret mint failed');
    throw new Error('OpenAI Realtime client secret mint failed');
  }
  const payload = await response.json() as { value?: string; expires_at?: number; session?: { expires_at?: number | string } };
  if (!payload.value) throw new Error('OpenAI Realtime client secret response was missing a secret');
  const rawExpiresAt = payload.expires_at ?? payload.session?.expires_at;
  const expiresAt = typeof rawExpiresAt === 'number' && rawExpiresAt > 0
    ? new Date(rawExpiresAt * 1000).toISOString()
    : new Date(Date.now() + config.REALTIME_SECRET_TTL_SECONDS * 1000).toISOString();
  return { clientSecret: payload.value, expiresAt };
}

async function resolveChatConnection(tenantId: string): Promise<ChatConnection> {
  const cached = chatConfigCache.get(tenantId);
  if (cached) return cached;

  const keys = await getTenantKeys(tenantId);
  const tenantChatKey = decryptOptional(keys.chat_api_key_enc, 'compatible_chat');
  const tenantBaseUrl = keys.chat_base_url?.trim() || null;
  let connection: ChatConnection;

  if (tenantBaseUrl || tenantChatKey) {
    if (!tenantBaseUrl || !tenantChatKey) {
      throw new Error(`Compatible chat endpoint and API key must both be configured for tenant "${tenantId}".`);
    }
    connection = { baseURL: await validateCompatibleBaseUrl(tenantBaseUrl), apiKey: tenantChatKey };
  } else {
    const baseURL = await validateCompatibleBaseUrl(config.OPENAI_COMPATIBLE_BASE_URL);
    const isOfficial = baseURL === OFFICIAL_OPENAI_BASE_URL;
    const apiKey = config.OPENAI_COMPATIBLE_API_KEY ?? (isOfficial ? await resolveOfficialApiKey(tenantId) : undefined);
    if (!apiKey) {
      throw new Error(`No OpenAI-compatible chat API key is configured for tenant "${tenantId}".`);
    }
    connection = { baseURL, apiKey };
  }

  chatConfigCache.set(tenantId, connection);
  return connection;
}

function getOfficialClient(apiKey: string): OpenAI {
  const cacheKey = `official:${apiKey}`;
  const cached = sdkClientCache.get(cacheKey);
  if (cached) return cached;
  const client = new OpenAI({ apiKey });
  sdkClientCache.set(cacheKey, client);
  return client;
}

const guardedCompatibleFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : input instanceof URL ? input.toString() : input;
  await validateCompatibleBaseUrl(url);
  return fetch(input, { ...init, redirect: 'error' });
};

function getChatClient(connection: ChatConnection): OpenAI {
  const cacheKey = `chat:${connection.baseURL}:${connection.apiKey}`;
  const cached = sdkClientCache.get(cacheKey);
  if (cached) return cached;
  const client = new OpenAI({ apiKey: connection.apiKey, baseURL: connection.baseURL, fetch: guardedCompatibleFetch });
  sdkClientCache.set(cacheKey, client);
  return client;
}

function supportsTemperature(model: string): boolean {
  return !/^gpt-5\.6(?:-|$)/i.test(model);
}

async function completeWithClient(
  client: OpenAI,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; expectJson?: boolean; model?: string } = {},
): Promise<AiResponse> {
  const { temperature = 0.7, maxTokens = 2048, expectJson = false } = options;
  const model = options.model ?? config.CHAT_MODEL;
  const response = await client.chat.completions.create({
    model,
    messages: messages.map((message) => ({ role: message.role, content: message.content })),
    ...(supportsTemperature(model) ? { temperature } : {}),
    max_completion_tokens: maxTokens,
    ...(expectJson ? { response_format: { type: 'json_object' as const } } : {}),
  });
  const choice = response.choices[0];
  return {
    content: choice?.message?.content ?? '',
    tokensIn: response.usage?.prompt_tokens ?? 0,
    tokensOut: response.usage?.completion_tokens ?? 0,
    model: response.model,
  };
}

export async function chatComplete(
  tenantId: string,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; expectJson?: boolean; model?: string } = {},
): Promise<AiResponse> {
  return completeWithClient(getChatClient(await resolveChatConnection(tenantId)), messages, options);
}

export async function officialChatComplete(
  tenantId: string,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; expectJson?: boolean; model?: string } = {},
): Promise<AiResponse> {
  return completeWithClient(getOfficialClient(await resolveOfficialApiKey(tenantId)), messages, options);
}

export interface ResearchSource { title: string; url: string; }
export interface ResearchResponse extends AiResponse { sources: ResearchSource[]; incomplete: boolean; }

export async function researchWithWebSearch(
  tenantId: string,
  systemPrompt: string,
  userPrompt: string,
  options: { maxTokens?: number } = {},
): Promise<ResearchResponse> {
  const response = await getOfficialClient(await resolveOfficialApiKey(tenantId)).responses.create({
    model: RESEARCH_MODEL,
    tools: [{ type: 'web_search_preview' }],
    max_output_tokens: options.maxTokens ?? 4096,
    ...(supportsTemperature(RESEARCH_MODEL) ? { temperature: 0 } : {}),
    instructions: systemPrompt,
    input: userPrompt,
  });

  const sourceMap = new Map<string, ResearchSource>();
  for (const item of response.output ?? []) {
    if (item.type !== 'message') continue;
    for (const block of item.content) {
      if (block.type !== 'output_text') continue;
      for (const annotation of block.annotations) {
        if (annotation.type === 'url_citation' && !sourceMap.has(annotation.url)) {
          sourceMap.set(annotation.url, { title: annotation.title || annotation.url, url: annotation.url });
        }
      }
    }
  }
  return {
    content: response.output_text ?? '', sources: [...sourceMap.values()], incomplete: response.status === 'incomplete',
    tokensIn: response.usage?.input_tokens ?? 0, tokensOut: response.usage?.output_tokens ?? 0, model: response.model,
  };
}

type StreamToken = { type: 'token'; text: string };
type StreamDone = { type: 'done'; tokensIn: number; tokensOut: number; model: string };
export type ChatStreamEvent = StreamToken | StreamDone;

export async function* chatCompleteStream(
  tenantId: string,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; model?: string } = {},
): AsyncGenerator<ChatStreamEvent> {
  const connection = await resolveChatConnection(tenantId);
  const model = options.model ?? config.CHAT_MODEL;
  const stream = await getChatClient(connection).chat.completions.create({
    model,
    messages: messages.map((message) => ({ role: message.role, content: message.content })),
    ...(supportsTemperature(model) ? { temperature: options.temperature ?? 0.7 } : {}),
    max_completion_tokens: options.maxTokens ?? 2048,
    stream: true,
    stream_options: { include_usage: true },
  });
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
}

const MIN_AUDIO_BYTES = 1200;
const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;
const CJK_LANGS = new Set(['ja', 'ko', 'zh']);

export async function transcribe(tenantId: string, audioBuffer: Buffer, filename: string, language?: string): Promise<{ text: string }> {
  if (audioBuffer.length < MIN_AUDIO_BYTES) return { text: '' };
  const file = new File([audioBuffer], filename, { type: 'audio/webm' });
  const response = await getOfficialClient(await resolveOfficialApiKey(tenantId)).audio.transcriptions.create({
    model: config.TRANSCRIPTION_MODEL, file, ...(language ? { language } : {}), temperature: 0,
  });
  const text = response.text ?? '';
  return language && !CJK_LANGS.has(language) && CJK_RE.test(text) ? { text: '' } : { text };
}

type TtsPersonality = 'skeptical' | 'friendly' | 'busy' | 'analytical' | 'champion';
function buildTtsInstructions(personality?: TtsPersonality, difficulty?: number): string | undefined {
  if (!personality || !difficulty) return undefined;
  const tone: Record<TtsPersonality, string> = {
    skeptical: 'doubtful, measured, questioning', friendly: 'warm, open, conversational', busy: 'brisk, slightly distracted, getting to the point', analytical: 'precise, deliberate, data-focused', champion: 'engaged, enthusiastic, collaborative',
  };
  if (difficulty === 1) return `A receptive business contact on a phone call; ${tone[personality]}. Approachable and willing to engage.`;
  if (difficulty === 3) return `A pressed, hard-to-impress executive on a phone call; ${tone[personality]}. Clipped delivery, flat affect, occasionally impatient.`;
  return `A busy professional on a phone call; ${tone[personality]}. Neutral, professional tone.`;
}

export async function textToSpeech(
  tenantId: string, text: string, voice: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer' = 'nova', options: { personality?: TtsPersonality; difficulty?: number } = {},
): Promise<NodeJS.ReadableStream> {
  const response = await getOfficialClient(await resolveOfficialApiKey(tenantId)).audio.speech.create({
    model: TTS_MODEL, voice, input: text, response_format: 'mp3',
    ...(buildTtsInstructions(options.personality, options.difficulty) ? { instructions: buildTtsInstructions(options.personality, options.difficulty) } : {}),
  });
  return response.body as unknown as NodeJS.ReadableStream;
}
