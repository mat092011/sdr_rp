import { config } from '../../../config.js';
import { logger } from '../../../lib/logger.js';
import { redactSecrets } from '../../../lib/redact.js';
import { EventQueue } from '../../../lib/event-queue.js';
import type { AiTranscriptEvent, AiTranscriptionStream, AiTranscriptionStreamOptions } from '../contracts.js';
import { AiProviderError } from '../contracts.js';

// Deepgram streaming STT client (C6a). Unlike the Cartesia TTS socket, Deepgram cannot multiplex:
// one socket carries one audio stream, so a session is a socket and there is no context id and no
// connection pool. Hand-rolled on the runtime's native WebSocket for the same reason as
// cartesia-ws.ts — the protocol is binary audio up and JSON down, and @deepgram/sdk would add a
// dependency to the hot path for no gain.
//
// Failure model: any socket error or unexpected close fails the in-flight session with
// AiProviderError. There is no retry here — the route owns whether the turn falls back to the batch
// /ai/transcribe path, exactly as the TTS facade owns the Standard-engine fallback.

export interface DeepgramSocket {
  send(data: string | ArrayBufferView): void;
  close(): void;
  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: (event: never) => void): void;
}

export type DeepgramSocketFactory = (url: string, headers: Record<string, string>) => DeepgramSocket;

// Bun's native WebSocket accepts a nonstandard `{ headers }` options bag, which keeps the API key out
// of the URL — Deepgram also accepts `?token=`, but a URL-borne key lands in every proxy and access
// log between here and the provider, so header auth is the only form used.
const defaultSocketFactory: DeepgramSocketFactory = (url, headers) =>
  new WebSocket(url, { headers } as unknown as string[]) as unknown as DeepgramSocket;

// E8: socket errors arrive as raw runtime objects and a malformed key makes the constructor quote the
// key back. Nothing downstream reads a structured cause, so flatten to a scrubbed string.
function redactCause(cause: unknown, apiKey: string): unknown {
  if (cause === undefined || cause === null) return cause;
  const text = cause instanceof Error ? cause.message : String(cause);
  return redactSecrets(text, apiKey);
}

function statusFrom(cause: unknown): number | undefined {
  const text = cause instanceof Error ? cause.message : String(cause ?? '');
  const match = /\b(4\d\d|5\d\d)\b/.exec(text);
  return match ? Number(match[1]) : undefined;
}

function wsFailure(cause: unknown): AiProviderError {
  const status = statusFrom(cause);
  if (status === 401 || status === 403) {
    return new AiProviderError('AI_PROVIDER_AUTH_FAILED', 'The AI provider rejected the configured API key.', 'deepgram', cause);
  }
  return new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The Deepgram transcription stream failed.', 'deepgram', cause);
}

// Query parameters are the whole configuration surface of the streaming API.
// Deliberately absent: `encoding` and `sample_rate`. The browser sends containerized
// audio/webm;codecs=opus straight off MediaRecorder and Deepgram auto-detects it; naming an encoding
// would make it decode Opus frames as raw PCM and return confident nonsense.
export function buildListenUrl(options: AiTranscriptionStreamOptions): string {
  const params = new URLSearchParams({
    model: options.model,
    // `interim_results` is not only for live text: UtteranceEnd is not emitted without it, and that
    // is the noisy-room fallback for when the audio VAD never hears silence.
    interim_results: 'true',
    punctuate: 'true',
    smart_format: 'true',
    endpointing: String(options.endpointingMs ?? config.AI_DEEPGRAM_ENDPOINTING_MS),
    utterance_end_ms: String(options.utteranceEndMs ?? config.AI_DEEPGRAM_UTTERANCE_END_MS),
  });
  // `multi` is Deepgram's code-switching model: one stream, several languages, which is what a rep
  // reaching for "sales" or "deals" mid-German actually produces. It replaces the call language
  // rather than joining it — the parameter takes one value.
  if (config.AI_DEEPGRAM_MULTILINGUAL) params.set('language', 'multi');
  else if (options.language) params.set('language', options.language);
  // Repeated, not comma-joined: Keyterm Prompting processes each occurrence separately and treats a
  // separator as part of the term.
  for (const term of options.keyterms ?? []) params.append('keyterm', term);
  return `${config.AI_DEEPGRAM_WS_URL}?${params.toString()}`;
}

interface ResultsFrame {
  type?: string;
  is_final?: boolean;
  speech_final?: boolean;
  // Position of this segment on the audio timeline, in seconds. Deepgram sends both on every
  // Results frame; together they say which audio the transcript is answering for, which is what the
  // route needs to separate transcription lag from the speaker's own pauses.
  start?: number;
  duration?: number;
  channel?: { alternatives?: { transcript?: string; words?: { start?: number }[] }[] };
}

function audioEndSecOf(frame: ResultsFrame): number | undefined {
  if (typeof frame.start !== 'number' || typeof frame.duration !== 'number') return undefined;
  return frame.start + frame.duration;
}

/**
 * Where the segment's **first word** sits on the audio timeline.
 *
 * Deliberately not `frame.start`, which is where the segment begins — and the first segment of a
 * session begins at 0 by definition, whatever preceded the speech. Reading it that way produced a
 * measurement that could only ever return zero (2026-08-18). Word timings are what actually locate
 * speech inside the audio.
 */
function firstWordStartSecOf(frame: ResultsFrame): number | undefined {
  const start = frame.channel?.alternatives?.[0]?.words?.[0]?.start;
  return typeof start === 'number' ? start : undefined;
}

export class DeepgramWsClient {
  constructor(private readonly socketFactory: DeepgramSocketFactory = defaultSocketFactory) {}

  open(apiKey: string, options: AiTranscriptionStreamOptions): AiTranscriptionStream {
    const queue = new EventQueue<AiTranscriptEvent>();
    const url = buildListenUrl(options);

    let socket: DeepgramSocket;
    try {
      socket = this.socketFactory(url, { Authorization: `Token ${apiKey}` });
    } catch (error) {
      // E6: the WebSocket constructor throws *synchronously* on a bad header value. Returning a
      // pre-failed stream rather than throwing keeps one error shape for the caller — it always gets
      // a stream and always learns about the failure by iterating.
      const message = redactSecrets((error as Error)?.message ?? '', apiKey);
      logger.error({ provider: 'deepgram', message }, 'deepgram-ws socket construction failed');
      queue.fail(new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The Deepgram WebSocket connection failed.', 'deepgram', message));
      return { send: () => {}, finish: () => {}, close: () => {}, events: drain(queue) };
    }

    let open = false;
    let settled = false;
    // Audio arrives from MediaRecorder ~100 ms after the rep starts talking, which can beat the
    // handshake. Holding the chunks rather than dropping them keeps the first word of the utterance —
    // the one most likely to be the prospect's name or the product.
    const pending: ArrayBufferView[] = [];
    let closeStreamRequested = false;

    const openTimer = setTimeout(() => {
      if (open || settled) return;
      settled = true;
      queue.fail(new AiProviderError('AI_PROVIDER_TIMEOUT', 'Timed out opening the Deepgram transcription stream.', 'deepgram'));
      try {
        socket.close();
      } catch {
        // Never opened.
      }
    }, config.AI_DEEPGRAM_WS_TIMEOUT_MS);

    socket.addEventListener('open', (() => {
      clearTimeout(openTimer);
      open = true;
      for (const chunk of pending) socket.send(chunk);
      pending.length = 0;
      if (closeStreamRequested) socket.send(JSON.stringify({ type: 'CloseStream' }));
    }) as never);

    socket.addEventListener('message', ((event: { data: unknown }) => {
      handleFrame(queue, event.data);
    }) as never);

    socket.addEventListener('error', ((event: unknown) => {
      clearTimeout(openTimer);
      if (settled) return;
      settled = true;
      const cause = redactCause(event, apiKey);
      logger.error({ provider: 'deepgram', cause }, 'deepgram-ws stream error');
      queue.fail(wsFailure(cause));
    }) as never);

    socket.addEventListener('close', (() => {
      clearTimeout(openTimer);
      if (settled) return;
      settled = true;
      // A close after CloseStream is the normal end of a session; anything else lost the stream.
      if (closeStreamRequested) queue.end();
      else queue.fail(new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The Deepgram WebSocket connection was lost.', 'deepgram'));
    }) as never);

    return {
      send(chunk: Buffer): void {
        if (settled || closeStreamRequested) return;
        if (open) socket.send(chunk);
        else pending.push(chunk);
      },
      finish(): void {
        if (settled || closeStreamRequested) return;
        closeStreamRequested = true;
        // Half-close: Deepgram flushes its last segment and then closes, so the final words of the
        // turn are not lost. Closing the socket outright would discard them.
        if (open) socket.send(JSON.stringify({ type: 'CloseStream' }));
      },
      close(): void {
        clearTimeout(openTimer);
        settled = true;
        queue.end();
        try {
          socket.close();
        } catch {
          // Already closed by the peer.
        }
      },
      events: drain(queue),
    };
  }
}

function handleFrame(queue: EventQueue<AiTranscriptEvent>, raw: unknown): void {
  let frame: ResultsFrame;
  try {
    frame = JSON.parse(String(raw)) as ResultsFrame;
  } catch {
    logger.warn('deepgram-ws: ignoring non-JSON frame');
    return;
  }

  if (frame.type === 'UtteranceEnd') {
    queue.push({ type: 'utteranceEnd' });
    return;
  }
  // `Metadata` closes every session and carries no transcript; `SpeechStarted` is barge-in territory
  // (F3), not C6a. Both are intentionally ignored.
  if (frame.type !== 'Results') return;

  const text = frame.channel?.alternatives?.[0]?.transcript ?? '';
  if (frame.is_final) {
    const audioEndSec = audioEndSecOf(frame);
    const audioStartSec = firstWordStartSecOf(frame);
    // An empty final is Deepgram acknowledging silence — pushing it would blank the live transcript
    // the rep is reading. `speech_final` still has to travel, because it is the end-of-turn signal.
    if (text.length > 0) {
      queue.push({ type: 'final', text, speechFinal: frame.speech_final === true, audioStartSec, audioEndSec });
    } else if (frame.speech_final === true) {
      queue.push({ type: 'final', text: '', speechFinal: true, audioStartSec, audioEndSec });
    }
    return;
  }
  if (text.length > 0) queue.push({ type: 'interim', text });
}

async function* drain(queue: EventQueue<AiTranscriptEvent>): AsyncGenerator<AiTranscriptEvent> {
  while (true) {
    const result = await queue.next();
    if (result.done) return;
    yield result.value;
  }
}

export const deepgramWs = new DeepgramWsClient();
