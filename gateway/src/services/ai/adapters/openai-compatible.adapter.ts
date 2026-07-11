import OpenAI from 'openai';
import { createTtlCache } from '../../../lib/cache.js';
import type { AiMessage, AiProviderAdapter, AiProviderCredentials, AiTextOptions } from '../contracts.js';
import { AiProviderError } from '../contracts.js';
import { validateProviderBaseUrl } from '../endpoint-security.js';
import { compatibleTokenLimit, supportsTemperature } from '../model-parameters.js';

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
  const client = new OpenAI({ apiKey: credentials.apiKey, baseURL, fetch: guardedFetch });
  clients.set(cacheKey, client);
  return client;
}

function failure(error: unknown) {
  return new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The OpenAI-compatible request failed.', 'openai-compatible', error);
}

export class OpenAiCompatibleAdapter implements AiProviderAdapter {
  readonly id = 'openai-compatible' as const;
  readonly capabilities = new Set(['text'] as const);

  async generateText(credentials: AiProviderCredentials, messages: AiMessage[], options: AiTextOptions) {
    try {
      const response = await (await clientFor(credentials)).chat.completions.create({
        model: options.model,
        messages: messages.map((message) => ({ role: message.role, content: message.content })),
        ...(supportsTemperature(options.model) && options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...compatibleTokenLimit(options.model, options.maxTokens ?? 2048),
        ...(options.expectJson ? { response_format: { type: 'json_object' as const } } : {}),
      });
      return {
        content: response.choices[0]?.message?.content ?? '',
        tokensIn: response.usage?.prompt_tokens ?? 0,
        tokensOut: response.usage?.completion_tokens ?? 0,
        model: response.model,
        provider: this.id,
      };
    } catch (error) {
      throw failure(error);
    }
  }

  async *streamText(credentials: AiProviderCredentials, messages: AiMessage[], options: AiTextOptions) {
    try {
      const stream = await (await clientFor(credentials)).chat.completions.create({
        model: options.model,
        messages: messages.map((message) => ({ role: message.role, content: message.content })),
        ...(supportsTemperature(options.model) && options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...compatibleTokenLimit(options.model, options.maxTokens ?? 2048),
        stream: true,
        stream_options: { include_usage: true },
      });
      let tokensIn = 0;
      let tokensOut = 0;
      let model = options.model;
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content ?? '';
        if (text) yield { type: 'token' as const, text };
        if (chunk.usage) {
          tokensIn = chunk.usage.prompt_tokens;
          tokensOut = chunk.usage.completion_tokens;
        }
        if (chunk.model) model = chunk.model;
      }
      yield { type: 'done' as const, tokensIn, tokensOut, model, provider: this.id };
    } catch (error) {
      throw failure(error);
    }
  }
}
