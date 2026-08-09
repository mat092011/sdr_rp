import OpenAI from 'openai';
import { createTtlCache } from '../../../lib/cache.js';
import { logger } from '../../../lib/logger.js';
import { redactSecrets } from '../../../lib/redact.js';
import type {
  AiChatMessage, AiChatTool, AiMessage, AiProviderAdapter, AiProviderCredentials, AiRealtimeOptions, AiResearchOptions,
  AiSpeechOptions, AiTextOptions, AiTranscriptionOptions,
} from '../contracts.js';
import { AiProviderError } from '../contracts.js';
import { supportsTemperature, usesReasoningEffort } from '../model-parameters.js';
import { readUsageDetails } from '../usage-details.js';

const clients = createTtlCache<string, OpenAI>(5 * 60_000);

function clientFor(credentials: AiProviderCredentials, fetchImpl: typeof fetch): OpenAI {
  const cached = clients.get(credentials.apiKey);
  if (cached) return cached;
  const client = new OpenAI({ apiKey: credentials.apiKey, fetch: fetchImpl });
  clients.set(credentials.apiKey, client);
  return client;
}

function messagesForSdk(messages: AiMessage[]) {
  return messages.map((message) => ({ role: message.role, content: message.content }));
}

// Log the raw upstream error (HTTP status/code from the OpenAI SDK) before wrapping it in the
// generic client-facing error, so `pm2 logs` shows the real cause. Without this a 404
// model_not_found and a 429 are the same single line — "The OpenAI request failed." — and
// diagnosing one costs an SSH session and a database query. Mirrors the openai-compatible adapter,
// which has logged this all along.
function providerFailure(error: unknown, context: { method: string; model: string }): AiProviderError {
  const e = error as { status?: number; code?: string | null; type?: string; name?: string; message?: string };
  logger.error(
    {
      provider: 'openai',
      method: context.method,
      model: context.model,
      status: e?.status,
      code: e?.code,
      type: e?.type,
      name: e?.name,
      // The SDK folds the upstream response body into `message`, and a malformed key makes the
      // runtime quote the key itself.
      message: redactSecrets(e?.message ?? ''),
    },
    'openai request failed',
  );
  if (e?.status === 401 || e?.status === 403) {
    return new AiProviderError('AI_PROVIDER_AUTH_FAILED', 'The AI provider rejected the configured API key.', 'openai', error);
  }
  return new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The OpenAI request failed.', 'openai', error);
}

// C7: `reasoning_effort`, only when the caller asked for one and the model is a reasoning model.
// Emits nothing otherwise, so every existing call site keeps sending a byte-identical body. The cast
// is the same one chatCompleteWithTools has always used: the SDK types the field as
// 'low' | 'medium' | 'high' and does not know about 'none', which the gpt-5.x line accepts.
function reasoningEffortField(options: AiTextOptions) {
  if (!options.reasoningEffort || !usesReasoningEffort(options.model)) return {};
  return { reasoning_effort: options.reasoningEffort as unknown as 'low' };
}

// The SDK raises APIConnectionTimeoutError when a per-request `timeout` elapses. Same question
// `routes/ai/chat-resilience.ts` asks of an already-wrapped cause, asked here while the SDK error is
// still in hand.
function isSdkTimeout(error: unknown): boolean {
  const e = error as { name?: string } | undefined;
  return e?.name === 'APIConnectionTimeoutError'
    || (error as object | undefined)?.constructor?.name === 'APIConnectionTimeoutError';
}

// SDK per-request overrides (2nd argument of create()) — only for callers that opted in. Typed
// structurally rather than as AiTextOptions so the transcription seam can opt into the same budget
// (E14) without pretending its options are text options.
function requestOptions(options: { timeoutMs?: number; maxRetries?: number }) {
  return {
    ...(options.timeoutMs !== undefined ? { timeout: options.timeoutMs } : {}),
    ...(options.maxRetries !== undefined ? { maxRetries: options.maxRetries } : {}),
  };
}

export class OpenAiAdapter implements AiProviderAdapter {
  readonly id = 'openai' as const;
  readonly capabilities = new Set(['text', 'research', 'transcription', 'speech', 'realtime'] as const);

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async generateText(credentials: AiProviderCredentials, messages: AiMessage[], options: AiTextOptions) {
    try {
      const response = await clientFor(credentials, this.fetchImpl).chat.completions.create({
        model: options.model,
        messages: messagesForSdk(messages),
        ...reasoningEffortField(options),
        ...(supportsTemperature(options.model) && options.temperature !== undefined ? { temperature: options.temperature } : {}),
        max_completion_tokens: options.maxTokens ?? 2048,
        ...(options.expectJson ? { response_format: { type: 'json_object' as const } } : {}),
      }, requestOptions(options));
      return {
        content: response.choices[0]?.message?.content ?? '',
        tokensIn: response.usage?.prompt_tokens ?? 0,
        tokensOut: response.usage?.completion_tokens ?? 0,
        ...readUsageDetails(response.usage),
        model: response.model,
        provider: this.id,
      };
    } catch (error) {
      throw providerFailure(error, { method: 'generateText', model: options.model });
    }
  }

  async chatCompleteWithTools(credentials: AiProviderCredentials, messages: AiChatMessage[], tools: AiChatTool[], options: AiTextOptions) {
    try {
      const response = await clientFor(credentials, this.fetchImpl).chat.completions.create({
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
        max_completion_tokens: options.maxTokens ?? 2048,
      });
      const message = response.choices[0]?.message;
      return {
        content: message?.content ?? null,
        toolCalls: message?.tool_calls?.map((call) => ({ id: call.id, name: call.function.name, arguments: call.function.arguments })) ?? null,
        tokensIn: response.usage?.prompt_tokens ?? 0,
        tokensOut: response.usage?.completion_tokens ?? 0,
        model: response.model,
        provider: this.id,
      };
    } catch (error) {
      throw providerFailure(error, { method: 'chatCompleteWithTools', model: options.model });
    }
  }

  async *streamText(credentials: AiProviderCredentials, messages: AiMessage[], options: AiTextOptions) {
    try {
      const stream = await clientFor(credentials, this.fetchImpl).chat.completions.create({
        model: options.model,
        messages: messagesForSdk(messages),
        ...reasoningEffortField(options),
        ...(supportsTemperature(options.model) && options.temperature !== undefined ? { temperature: options.temperature } : {}),
        max_completion_tokens: options.maxTokens ?? 2048,
        stream: true,
        stream_options: { include_usage: true },
      }, requestOptions(options));
      let tokensIn = 0;
      let tokensOut = 0;
      let details: ReturnType<typeof readUsageDetails> = {};
      let model = options.model;
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content ?? '';
        if (text) yield { type: 'token' as const, text };
        if (chunk.usage) {
          tokensIn = chunk.usage.prompt_tokens;
          tokensOut = chunk.usage.completion_tokens;
          // M2: the cached/reasoning breakdown rides the same final usage payload as the counts.
          details = readUsageDetails(chunk.usage);
        }
        if (chunk.model) model = chunk.model;
      }
      yield { type: 'done' as const, tokensIn, tokensOut, ...details, model, provider: this.id };
    } catch (error) {
      throw providerFailure(error, { method: 'streamText', model: options.model });
    }
  }

  async research(credentials: AiProviderCredentials, systemPrompt: string, userPrompt: string, options: AiResearchOptions) {
    try {
      const response = await clientFor(credentials, this.fetchImpl).responses.create({
        model: options.model,
        tools: [{ type: 'web_search_preview' }],
        max_output_tokens: options.maxTokens ?? 4096,
        ...(supportsTemperature(options.model) ? { temperature: 0 } : {}),
        instructions: systemPrompt,
        input: userPrompt,
      });
      const sourceMap = new Map<string, { title: string; url: string }>();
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
        content: response.output_text ?? '',
        sources: [...sourceMap.values()],
        incomplete: response.status === 'incomplete',
        tokensIn: response.usage?.input_tokens ?? 0,
        tokensOut: response.usage?.output_tokens ?? 0,
        model: response.model,
        provider: this.id,
      };
    } catch (error) {
      throw providerFailure(error, { method: 'research', model: options.model });
    }
  }

  async transcribe(credentials: AiProviderCredentials, audio: Buffer, filename: string, options: AiTranscriptionOptions) {
    try {
      const file = new File([audio], filename, { type: 'audio/webm' });
      const response = await clientFor(credentials, this.fetchImpl).audio.transcriptions.create({
        model: options.model,
        file,
        ...(options.language ? { language: options.language } : {}),
        temperature: 0,
      }, requestOptions(options));
      return { text: response.text ?? '', model: options.model, provider: this.id };
    } catch (error) {
      // E14 — only this seam distinguishes the SDK's timeout, because only this seam sets one by
      // default (AI_STT_TIMEOUT_MS). AI_PROVIDER_TIMEOUT is 504 + a retry hint instead of a flat 502,
      // so a silent upstream tells the rep to try the turn again. The text seam keeps its own
      // classification: `chat.ts` already re-reads timeouts through `isProviderTimeout` downstream,
      // and reclassifying here would change which turns `chat-resilience` treats as fallback-worthy.
      if (isSdkTimeout(error)) {
        throw new AiProviderError('AI_PROVIDER_TIMEOUT', 'OpenAI did not respond in time.', 'openai', error);
      }
      throw providerFailure(error, { method: 'transcribe', model: options.model });
    }
  }

  async synthesizeSpeech(credentials: AiProviderCredentials, text: string, options: AiSpeechOptions) {
    try {
      const response = await clientFor(credentials, this.fetchImpl).audio.speech.create({
        model: options.model,
        // Our TtsVoice union is ahead of the SDK's typed enum (e.g. marin/cedar); the API accepts them.
        voice: options.voice as OpenAI.Audio.SpeechCreateParams['voice'],
        input: text,
        response_format: 'mp3',
        ...(options.instructions ? { instructions: options.instructions } : {}),
      });
      return { stream: response.body as unknown as NodeJS.ReadableStream, model: options.model, provider: this.id };
    } catch (error) {
      throw providerFailure(error, { method: 'synthesizeSpeech', model: options.model });
    }
  }

  async createRealtimeSession(credentials: AiProviderCredentials, options: AiRealtimeOptions) {
    try {
      const response = await this.fetchImpl('https://api.openai.com/v1/realtime/client_secrets', {
        method: 'POST',
        headers: { Authorization: `Bearer ${credentials.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expires_after: { anchor: 'created_at', seconds: options.ttlSeconds },
          session: {
            type: 'realtime', model: options.model, instructions: options.instructions,
            tools: options.tools, tool_choice: 'auto',
            // Reasoning is sent only when AI_REALTIME_REASONING_EFFORT is set. Ops must pair it
            // with a reasoning-capable model; a model rejection is not retried or downgraded.
            ...(options.reasoningEffort ? { reasoning: { effort: options.reasoningEffort } } : {}),
            audio: {
              output: { voice: options.voice },
              input: {
                transcription: { model: options.transcriptionModel, language: options.language },
                turn_detection: {
                  type: 'semantic_vad',
                  interrupt_response: true,
                  ...(options.turnDetection?.eagerness ? { eagerness: options.turnDetection.eagerness } : {}),
                  ...(options.turnDetection?.idleTimeoutMs !== undefined
                    ? { idle_timeout_ms: options.turnDetection.idleTimeoutMs }
                    : {}),
                },
                ...(options.noiseReduction ? { noise_reduction: { type: options.noiseReduction } } : {}),
              },
            },
          },
        }),
      });
      if (!response.ok) throw new Error(`Realtime client secret request failed with ${response.status}`);
      const payload = await response.json() as { value?: string; expires_at?: number; session?: { expires_at?: number | string } };
      if (!payload.value) throw new Error('Realtime client secret response was missing a secret');
      const rawExpiresAt = payload.expires_at ?? payload.session?.expires_at;
      const expiresAt = typeof rawExpiresAt === 'number' && rawExpiresAt > 0
        ? new Date(rawExpiresAt * 1000).toISOString()
        : new Date(Date.now() + options.ttlSeconds * 1000).toISOString();
      return { clientSecret: payload.value, expiresAt, model: options.model, provider: this.id };
    } catch (error) {
      throw providerFailure(error, { method: 'createRealtimeSession', model: options.model });
    }
  }

  invalidate(credentials: AiProviderCredentials): void {
    clients.delete(credentials.apiKey);
  }

  // E8: `models.list()` costs no tokens and still exercises authentication, which is the only thing
  // a stored key can get wrong.
  async verifyCredentials(credentials: AiProviderCredentials): Promise<void> {
    try {
      await clientFor(credentials, this.fetchImpl).models.list();
    } catch (error) {
      throw providerFailure(error, { method: 'verifyCredentials', model: '-' });
    }
  }
}
