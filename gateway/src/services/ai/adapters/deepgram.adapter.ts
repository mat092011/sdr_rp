import { config } from '../../../config.js';
import type {
  AiProviderAdapter,
  AiProviderCredentials,
  AiTranscriptionOptions,
  AiTranscriptionStream,
  AiTranscriptionStreamOptions,
} from '../contracts.js';
import { AiProviderError } from '../contracts.js';
import { deepgramWs, type DeepgramWsClient } from './deepgram-ws.js';

// Deepgram Nova-3 (C6a) — the transcription capability on two seams:
//   transcribe()       prerecorded REST, so AI_TRANSCRIPTION_PROVIDER=deepgram also serves the batch
//                      /ai/transcribe route and the two paths cannot disagree about the model.
//   transcribeStream() the live socket in deepgram-ws.ts, which is where the latency win is.
//
// Nova-3 was chosen over Cartesia Ink because it covers all four shipped languages; Ink streams
// English only (roadmap, `C6·vendor`, 2026-08-04).

function providerFailure(status: number | undefined, cause: unknown): AiProviderError {
  if (status === 401 || status === 403) {
    return new AiProviderError('AI_PROVIDER_AUTH_FAILED', 'The AI provider rejected the configured API key.', 'deepgram', cause);
  }
  // E14 — `AbortSignal.timeout()` aborts with a `TimeoutError` DOMException. It maps to 504 and is
  // classified transient, unlike the 500 every other failure gets, so a silent upstream reads as
  // "retry this turn" rather than "the request was wrong".
  if ((cause as { name?: string } | undefined)?.name === 'TimeoutError') {
    return new AiProviderError('AI_PROVIDER_TIMEOUT', 'Deepgram did not respond in time.', 'deepgram', cause);
  }
  return new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The Deepgram request failed.', 'deepgram', cause);
}

interface PrerecordedResponse {
  results?: {
    channels?: { alternatives?: { transcript?: string }[] }[];
  };
}

export class DeepgramAdapter implements AiProviderAdapter {
  readonly id = 'deepgram' as const;
  readonly capabilities = new Set(['transcription' as const]);

  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly ws: DeepgramWsClient = deepgramWs,
  ) {}

  async transcribe(credentials: AiProviderCredentials, audio: Buffer, filename: string, options: AiTranscriptionOptions) {
    // The prerecorded endpoint takes the raw container as the body and everything else as query
    // params — no multipart, so `filename` is only ever a content-type hint.
    const params = new URLSearchParams({ model: options.model, punctuate: 'true', smart_format: 'true' });
    if (options.language) params.set('language', options.language);

    let response: Response;
    try {
      response = await this.fetchImpl(`${config.AI_DEEPGRAM_BASE_URL}/listen?${params.toString()}`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${credentials.apiKey}`,
          'Content-Type': filename.endsWith('.wav') ? 'audio/wav' : 'audio/webm',
        },
        body: new Uint8Array(audio),
        ...(options.timeoutMs !== undefined ? { signal: AbortSignal.timeout(options.timeoutMs) } : {}),
      });
    } catch (error) {
      throw providerFailure(undefined, error);
    }

    if (!response.ok) {
      throw providerFailure(response.status, await response.text().catch(() => ''));
    }

    const body = (await response.json()) as PrerecordedResponse;
    return {
      text: body.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '',
      model: options.model,
      provider: this.id,
    };
  }

  transcribeStream(credentials: AiProviderCredentials, options: AiTranscriptionStreamOptions): AiTranscriptionStream {
    return this.ws.open(credentials.apiKey, options);
  }

  async verifyCredentials(credentials: AiProviderCredentials): Promise<void> {
    // E8: prove the key before it is stored. The project list is the cheapest authenticated call
    // Deepgram has — it spends no transcription minutes, unlike synthesizing a probe clip.
    let response: Response;
    try {
      response = await this.fetchImpl(`${config.AI_DEEPGRAM_BASE_URL}/projects`, {
        headers: { Authorization: `Token ${credentials.apiKey}` },
      });
    } catch (error) {
      throw providerFailure(undefined, error);
    }
    if (!response.ok) throw providerFailure(response.status, await response.text().catch(() => ''));
  }
}
