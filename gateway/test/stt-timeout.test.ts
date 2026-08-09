import { describe, expect, it } from 'bun:test';
import { DeepgramAdapter } from '../src/services/ai/adapters/deepgram.adapter.js';
import { OpenAiAdapter } from '../src/services/ai/adapters/openai.adapter.js';
import { AiProviderError } from '../src/services/ai/contracts.js';

/**
 * E14 — the prerecorded transcription seam had no deadline on either provider.
 *
 * A provider that accepted the upload and then went quiet held `POST /ai/transcribe` open with no
 * reply: the route awaited it forever, the rep sat in a turn that could not end, and the only thing
 * that ever closed the connection was something outside the gateway. `AI_STT_TIMEOUT_MS` is that
 * deadline, and the code it raises matters as much as the deadline itself — `AI_PROVIDER_TIMEOUT` is
 * the one provider failure `plugins/error-handler.ts` answers with **504 + a retry hint** instead of a
 * flat 502, which is what lets the client offer the turn again rather than call it a bad request.
 */

// Distinct keys: the OpenAI adapter caches clients (and their fetch) per apiKey, so a shared key here
// would hand the next test file a client wired to the silent upstream below.
const DEEPGRAM_CREDENTIALS = { apiKey: 'test-key-stt-deepgram' };
const OPENAI_CREDENTIALS = { apiKey: 'test-key-stt-openai-timeout' };
const AUDIO = Buffer.alloc(2048, 1);

// A provider that accepts the request and then says nothing at all — the failure mode a plain
// `await fetch()` cannot survive. It resolves only if the caller aborts it.
function silentUpstream(): typeof fetch {
  return ((_url: string, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject((init.signal as AbortSignal).reason);
      });
    })) as unknown as typeof fetch;
}

describe('STT deadline — Deepgram prerecorded', () => {
  it('raises AI_PROVIDER_TIMEOUT rather than hanging when the provider goes quiet', async () => {
    const adapter = new DeepgramAdapter(silentUpstream());

    const failure = await adapter
      .transcribe(DEEPGRAM_CREDENTIALS, AUDIO, 'audio.webm', { model: 'nova-3', timeoutMs: 50 })
      .then(() => null, (error: unknown) => error);

    expect(failure).toBeInstanceOf(AiProviderError);
    expect((failure as AiProviderError).code).toBe('AI_PROVIDER_TIMEOUT');
    expect((failure as AiProviderError).provider).toBe('deepgram');
  });

  it('sends no signal when no deadline was configured, so existing callers are unchanged', async () => {
    let sawSignal: unknown = 'not-called';
    const captureFetch = ((_url: string, init?: RequestInit) => {
      sawSignal = init?.signal;
      return Promise.resolve(
        new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: 'hi' }] }] } }), {
          status: 200,
        }),
      );
    }) as unknown as typeof fetch;

    const result = await new DeepgramAdapter(captureFetch).transcribe(DEEPGRAM_CREDENTIALS, AUDIO, 'audio.webm', {
      model: 'nova-3',
    });

    expect(result.text).toBe('hi');
    expect(sawSignal).toBeUndefined();
  });
});

describe('STT deadline — OpenAI prerecorded', () => {
  it('raises AI_PROVIDER_TIMEOUT rather than hanging when the provider goes quiet', async () => {
    const adapter = new OpenAiAdapter(silentUpstream());

    const failure = await adapter
      .transcribe(OPENAI_CREDENTIALS, AUDIO, 'audio.webm', { model: 'gpt-4o-mini-transcribe', timeoutMs: 50 })
      .then(() => null, (error: unknown) => error);

    expect(failure).toBeInstanceOf(AiProviderError);
    expect((failure as AiProviderError).code).toBe('AI_PROVIDER_TIMEOUT');
    expect((failure as AiProviderError).provider).toBe('openai');
  });
});
