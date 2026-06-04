import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '../lib/supabase.js';
import { decrypt } from './encryption.js';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import type { AiProvider, AiResponse } from '../types/index.js';

interface TenantAiKeys {
  openai_key_enc: string | null;
  gemini_key_enc: string | null;
  anthropic_key_enc: string | null;
}

async function resolveApiKey(tenantId: string, provider: AiProvider): Promise<string> {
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

  if (tenantKey) return tenantKey;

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
  return fallback;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export async function chatComplete(
  tenantId: string,
  provider: AiProvider,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; expectJson?: boolean } = {},
): Promise<AiResponse> {
  const apiKey = await resolveApiKey(tenantId, provider);
  const { temperature = 0.7, maxTokens = 2048, expectJson = false } = options;

  if (provider === 'openai') {
    const client = new OpenAI({ apiKey });
    const response = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature,
      max_tokens: maxTokens,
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

  if (provider === 'anthropic') {
    const client = new Anthropic({ apiKey });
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
      model: 'claude-sonnet-4-6',
      max_tokens: maxTokens,
      system: systemMsg?.content,
      messages: anthropicMessages,
    });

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
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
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

    const chat = model.startChat({ history });
    const result = await chat.sendMessage(prompt);
    const text = result.response.text();
    const usage = result.response.usageMetadata;

    return {
      content: text,
      tokensIn: usage?.promptTokenCount ?? 0,
      tokensOut: usage?.candidatesTokenCount ?? 0,
      model: 'gemini-1.5-flash',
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
  const client = new OpenAI({ apiKey });

  const response = await client.responses.create({
    model: RESEARCH_MODEL,
    tools: [{ type: 'web_search_preview' }],
    max_output_tokens: maxTokens,
    temperature: 0,
    instructions: systemPrompt,
    input: userPrompt,
  });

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

export async function* chatCompleteStream(
  tenantId: string,
  provider: AiProvider,
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
): AsyncGenerator<ChatStreamEvent> {
  const apiKey = await resolveApiKey(tenantId, provider);
  const { temperature = 0.7, maxTokens = 2048 } = options;

  if (provider === 'openai') {
    const client = new OpenAI({ apiKey });
    const stream = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature,
      max_tokens: maxTokens,
      stream: true,
      stream_options: { include_usage: true },
    });

    let tokensIn = 0;
    let tokensOut = 0;
    let model = 'gpt-4o-mini';

    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content ?? '';
      if (text) yield { type: 'token', text };
      if (chunk.usage) {
        tokensIn = chunk.usage.prompt_tokens;
        tokensOut = chunk.usage.completion_tokens;
      }
      if (chunk.model) model = chunk.model;
    }

    yield { type: 'done', tokensIn, tokensOut, model };
    return;
  }

  if (provider === 'anthropic') {
    const client = new Anthropic({ apiKey });
    const systemMsg = messages.find((m) => m.role === 'system');
    const chatMessages = messages.filter((m) => m.role !== 'system');

    const stream = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: maxTokens,
      system: systemMsg?.content,
      messages: chatMessages.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      stream: true,
    });

    let tokensIn = 0;
    let tokensOut = 0;
    let model = 'claude-sonnet-4-6';

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield { type: 'token', text: event.delta.text };
      }
      if (event.type === 'message_start') {
        tokensIn = event.message.usage.input_tokens;
        model = event.message.model;
      }
      if (event.type === 'message_delta') {
        tokensOut = event.usage.output_tokens;
      }
    }

    yield { type: 'done', tokensIn, tokensOut, model };
    return;
  }

  if (provider === 'gemini') {
    const genAI = new GoogleGenerativeAI(apiKey);
    const genModel = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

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
    const result = await chat.sendMessageStream(prompt);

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
      model: 'gemini-1.5-flash',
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
  const client = new OpenAI({ apiKey });

  const file = new File([audioBuffer], filename, { type: 'audio/webm' });
  const response = await client.audio.transcriptions.create({
    model: 'whisper-1',
    file,
    // Language hint stops Whisper drifting into another language on quiet input.
    ...(language ? { language } : {}),
    temperature: 0,
  });

  const text = response.text ?? '';
  // Safety net: non-CJK call but CJK output → hallucination, drop it.
  if (language && !CJK_LANGS.has(language) && CJK_RE.test(text)) return { text: '' };

  return { text };
}

export async function textToSpeech(
  tenantId: string,
  text: string,
  voice: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer' = 'nova',
): Promise<NodeJS.ReadableStream> {
  const apiKey = await resolveApiKey(tenantId, 'openai');
  const client = new OpenAI({ apiKey });

  const response = await client.audio.speech.create({
    model: 'tts-1',
    voice,
    input: text,
    response_format: 'mp3',
  });

  return response.body as unknown as NodeJS.ReadableStream;
}
