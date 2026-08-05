import OpenAI from 'openai';
import type { ChatCompletionCreateParamsNonStreaming, ChatCompletionCreateParamsStreaming } from 'openai/resources/chat/completions';
import { createTtlCache } from '../../../lib/cache.js';
import { logger } from '../../../lib/logger.js';
import { redactSecrets } from '../../../lib/redact.js';
import type { AiChatMessage, AiChatTool, AiMessage, AiProviderAdapter, AiProviderCredentials, AiTextOptions } from '../contracts.js';
import { AiProviderError } from '../contracts.js';
import { validateProviderBaseUrl } from '../endpoint-security.js';
import { compatibleTokenLimit, supportsTemperature, usesReasoningEffort } from '../model-parameters.js';
import { isOpenRouter, openRouterBodyExtras, openRouterHeaders, readCost } from '../openrouter.js';
import { readUsageDetails } from '../usage-details.js';

// Fail fast instead of hanging on a slow/stuck compatible endpoint. The OpenAI SDK default
// is a 10-minute timeout, which surfaces to Train as a long freeze before the error.
const REQUEST_TIMEOUT_MS = 60_000;

const clients = createTtlCache<string, OpenAI>(5 * 60_000);

async function clientFor(credentials: AiProviderCredentials): Promise<OpenAI> {
  if (!credentials.baseUrl) throw new Error('OpenAI-compatible credentials require a base URL');
  const baseURL = await validateProviderBaseUrl(credentials.baseUrl);
  const cacheKey = `${baseURL}:${credentials.apiKey}`;
  const cached = clients.get(cacheKey);
  if (cached) return cached;
  const guardedFetch: typeof fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : input instanceof URL ? input.toString() : input;
    await validateProviderBaseUrl(url);
    return fetch(input, { ...init, redirect: 'error' });
  };
  const client = new OpenAI({
    apiKey: credentials.apiKey,
    baseURL,
    fetch: guardedFetch,
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: 2,
    // App attribution, OpenRouter only. Every other compatible endpoint keeps the SDK's own headers.
    ...(isOpenRouter(baseURL) ? { defaultHeaders: openRouterHeaders() } : {}),
  });
  clients.set(cacheKey, client);
  return client;
}

// Log the raw upstream error (HTTP status/code from the OpenAI SDK) before wrapping it in the
// generic client-facing error, so `pm2 logs gateway` shows the real cause (429, timeout,
// model_not_found, 401 …). The wrapped AiProviderError hides all of that from the UI.
function failure(error: unknown, context: { method: string; model: string }) {
  const e = error as { status?: number; code?: string | null; type?: string; name?: string; message?: string };
  logger.error(
    {
      provider: 'openai-compatible',
      method: context.method,
      model: context.model,
      status: e?.status,
      code: e?.code,
      type: e?.type,
      name: e?.name,
      // E8: the SDK folds the upstream response body into `message`, and a malformed key makes the
      // runtime quote the key itself. `cause` deliberately keeps the raw error — ai-api.service.ts
      // reads `cause.status` to bust the credential cache on 401/403.
      message: redactSecrets(e?.message ?? ''),
    },
    'openai-compatible request failed',
  );
  // Upstream 401/403 means the stored tenant key is invalid/insufficient — permanent until the
  // key is fixed, so it must not look like a transient provider outage (no retryAfter, no retry).
  if (e?.status === 401 || e?.status === 403) {
    return new AiProviderError('AI_PROVIDER_AUTH_FAILED', 'The AI provider rejected the configured API key.', 'openai-compatible', error);
  }
  return new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The OpenAI-compatible request failed.', 'openai-compatible', error);
}

// C7: `reasoning_effort`, only when the caller asked for one and the model is a reasoning model.
// Emits nothing otherwise, so every existing call site keeps sending a byte-identical body. The cast
// is the same one chatCompleteWithTools has always used: the SDK types the field as
// 'low' | 'medium' | 'high' and does not know about 'none', which the gpt-5.x line accepts.
function reasoningEffortField(options: AiTextOptions) {
  if (!options.reasoningEffort || !usesReasoningEffort(options.model)) return {};
  return { reasoning_effort: options.reasoningEffort as unknown as 'low' };
}

// SDK per-request overrides (2nd argument of create()) — only for callers that opted in. The
// cached client keeps timeout 60s / maxRetries 2 for everyone else; the Train chat turn passes
// maxRetries 0 so the gateway's own retry doesn't stack on the SDK's.
function requestOptions(options: AiTextOptions) {
  return {
    ...(options.timeoutMs !== undefined ? { timeout: options.timeoutMs } : {}),
    ...(options.maxRetries !== undefined ? { maxRetries: options.maxRetries } : {}),
  };
}

export class OpenAiCompatibleAdapter implements AiProviderAdapter {
  readonly id = 'openai-compatible' as const;
  readonly capabilities = new Set(['text'] as const);

  async generateText(credentials: AiProviderCredentials, messages: AiMessage[], options: AiTextOptions) {
    try {
      const body = {
        model: options.model,
        messages: messages.map((message) => ({ role: message.role, content: message.content })),
        ...reasoningEffortField(options),
        ...(supportsTemperature(options.model) && options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...compatibleTokenLimit(options.model, options.maxTokens ?? 2048),
        ...(options.expectJson ? { response_format: { type: 'json_object' as const } } : {}),
        ...openRouterBodyExtras(credentials.baseUrl, options.routing),
      // The SDK types the body as OpenAI's own params, so OpenRouter's top-level `models` /
      // `provider` fields do not typecheck. They are valid on the wire, and the helper emits
      // nothing at all for any other endpoint — so the cast is the whole cost of supporting them.
      } as ChatCompletionCreateParamsNonStreaming;
      const response = await (await clientFor(credentials)).chat.completions.create(body, requestOptions(options));
      return {
        content: response.choices[0]?.message?.content ?? '',
        tokensIn: response.usage?.prompt_tokens ?? 0,
        tokensOut: response.usage?.completion_tokens ?? 0,
        costUsd: readCost(response.usage),
        ...readUsageDetails(response.usage),
        // OpenRouter answers with whichever model actually served the request, so a fallback that
        // fired is visible in usage_events rather than silently attributed to the primary.
        model: response.model,
        provider: this.id,
      };
    } catch (error) {
      throw failure(error, { method: 'generateText', model: options.model });
    }
  }

  async chatCompleteWithTools(credentials: AiProviderCredentials, messages: AiChatMessage[], tools: AiChatTool[], options: AiTextOptions) {
    try {
      const body = {
        model: options.model,
        messages: messages.map((message) => {
          if (message.role === 'tool') return { role: 'tool' as const, tool_call_id: message.toolCallId, content: message.content };
          if (message.role === 'assistant' && message.toolCalls) {
            return { role: 'assistant' as const, content: message.content, tool_calls: message.toolCalls.map((call) => ({ id: call.id, type: 'function' as const, function: { name: call.name, arguments: call.arguments } })) };
          }
          return { role: message.role, content: message.content };
        }),
        tools,
        tool_choice: 'auto',
        ...(usesReasoningEffort(options.model) ? { reasoning_effort: 'none' as unknown as 'low' } : {}),
        ...(supportsTemperature(options.model) && options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...compatibleTokenLimit(options.model, options.maxTokens ?? 2048),
        ...openRouterBodyExtras(credentials.baseUrl, options.routing),
      } as ChatCompletionCreateParamsNonStreaming;
      const response = await (await clientFor(credentials)).chat.completions.create(body);
      const message = response.choices[0]?.message;
      return {
        content: message?.content ?? null,
        toolCalls: message?.tool_calls?.map((call) => ({ id: call.id, name: call.function.name, arguments: call.function.arguments })) ?? null,
        tokensIn: response.usage?.prompt_tokens ?? 0,
        tokensOut: response.usage?.completion_tokens ?? 0,
        costUsd: readCost(response.usage),
        model: response.model,
        provider: this.id,
      };
    } catch (error) {
      throw failure(error, { method: 'chatCompleteWithTools', model: options.model });
    }
  }

  async *streamText(credentials: AiProviderCredentials, messages: AiMessage[], options: AiTextOptions) {
    try {
      const body = {
        model: options.model,
        messages: messages.map((message) => ({ role: message.role, content: message.content })),
        ...reasoningEffortField(options),
        ...(supportsTemperature(options.model) && options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...compatibleTokenLimit(options.model, options.maxTokens ?? 2048),
        stream: true,
        stream_options: { include_usage: true },
        ...openRouterBodyExtras(credentials.baseUrl, options.routing),
      } as ChatCompletionCreateParamsStreaming;
      const stream = await (await clientFor(credentials)).chat.completions.create(body, requestOptions(options));
      let tokensIn = 0;
      let tokensOut = 0;
      let costUsd: number | undefined;
      let details: ReturnType<typeof readUsageDetails> = {};
      let model = options.model;
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content ?? '';
        if (text) yield { type: 'token' as const, text };
        if (chunk.usage) {
          tokensIn = chunk.usage.prompt_tokens;
          tokensOut = chunk.usage.completion_tokens;
          // OpenRouter carries the cost on the same final chunk as the token counts.
          costUsd = readCost(chunk.usage);
          // M2: the cached/reasoning breakdown rides the same final usage payload — but only if the
          // endpoint sends one, which is itself part of what M2 measures.
          details = readUsageDetails(chunk.usage);
        }
        if (chunk.model) model = chunk.model;
      }
      yield { type: 'done' as const, tokensIn, tokensOut, costUsd, ...details, model, provider: this.id };
    } catch (error) {
      throw failure(error, { method: 'streamText', model: options.model });
    }
  }

  // E8: token-free auth check. A compatible endpoint need not implement /models — the caller treats
  // anything other than a definitive rejection as "could not verify" and saves anyway.
  async verifyCredentials(credentials: AiProviderCredentials): Promise<void> {
    try {
      await (await clientFor(credentials)).models.list();
    } catch (error) {
      throw failure(error, { method: 'verifyCredentials', model: '-' });
    }
  }
}
