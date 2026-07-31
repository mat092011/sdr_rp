import { createHash } from 'node:crypto';
import { PassThrough } from 'node:stream';
import { config } from '../../config.js';

// In-process LRU for synthesized speech (rework 2026-07-16 §3.2, task A4). Keyed on the full
// generation input; tenant-neutral by design — the audio depends only on text/voice/instructions/
// model/provider/format, so identical lines are shared across calls and tenants. `provider` + `format`
// keep OpenAI and Cartesia audio (and future output formats) from colliding for the same text/voice.
// Revisit the key if prompts ever leak tenant data into TTS text.
export function ttsCacheKey(
  text: string,
  voice: string,
  instructions: string | undefined,
  model: string,
  provider: string,
  format: string,
): string {
  return createHash('sha256')
    .update(`${text}|${voice}|${instructions ?? ''}|${model}|${provider}|${format}`)
    .digest('hex');
}

interface TtsCacheEntry {
  body: Buffer;
  expiresAt: number;
}

export interface TtsCacheOptions {
  ttlMs: number;
  maxBytes: number;
}

export interface TtsCache {
  get(key: string): Buffer | undefined;
  set(key: string, body: Buffer): void;
  clear(): void;
  readonly sizeBytes: number;
  readonly entryCount: number;
}

export function createTtsCache(options: TtsCacheOptions): TtsCache {
  const store = new Map<string, TtsCacheEntry>();
  let sizeBytes = 0;

  const remove = (key: string) => {
    const entry = store.get(key);
    if (!entry) return;
    sizeBytes -= entry.body.byteLength;
    store.delete(key);
  };

  return {
    get(key) {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        remove(key);
        return undefined;
      }
      // LRU touch: re-insert so Map iteration order tracks recency.
      store.delete(key);
      store.set(key, entry);
      return entry.body;
    },
    set(key, body) {
      if (options.ttlMs <= 0 || body.byteLength > options.maxBytes) return;
      remove(key);
      while (sizeBytes + body.byteLength > options.maxBytes && store.size > 0) {
        remove(store.keys().next().value as string);
      }
      store.set(key, { body, expiresAt: Date.now() + options.ttlMs });
      sizeBytes += body.byteLength;
    },
    clear() {
      store.clear();
      sizeBytes = 0;
    },
    get sizeBytes() {
      return sizeBytes;
    },
    get entryCount() {
      return store.size;
    },
  };
}

/**
 * Pass provider audio through unchanged while accumulating it for the cache. `onComplete` fires
 * only when the source ends cleanly — an errored or abandoned stream is never cached, and a body
 * that outgrows `maxCaptureBytes` is passed through but not captured.
 *
 * Adapters type their stream as NodeJS.ReadableStream, but the OpenAI adapter actually returns the
 * fetch Response's web ReadableStream cast to it — detect and pump both shapes.
 */
export function captureForCache(
  stream: NodeJS.ReadableStream,
  maxCaptureBytes: number,
  onComplete: (body: Buffer) => void,
): NodeJS.ReadableStream {
  const out = new PassThrough();
  let chunks: Buffer[] = [];
  let captured = 0;
  let overflow = false;

  const capture = (chunk: Buffer) => {
    if (overflow) return;
    captured += chunk.byteLength;
    if (captured > maxCaptureBytes) {
      overflow = true;
      chunks = [];
      return;
    }
    chunks.push(chunk);
  };

  const finish = () => {
    if (!overflow && chunks.length > 0) onComplete(Buffer.concat(chunks));
  };

  const maybeWeb = stream as unknown as ReadableStream<Uint8Array>;
  if (typeof maybeWeb.getReader === 'function') {
    const reader = maybeWeb.getReader();
    void (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = Buffer.from(value);
          capture(chunk);
          if (!out.write(chunk)) {
            await new Promise<void>((resolve) => out.once('drain', resolve));
          }
        }
        finish();
        out.end();
      } catch (error) {
        out.destroy(error as Error);
      }
    })();
  } else {
    stream.on('data', (chunk: Buffer) => capture(chunk));
    stream.on('end', finish);
    stream.on('error', (error) => out.destroy(error as Error));
    stream.pipe(out);
  }

  return out;
}

/**
 * Generator sibling of `captureForCache` for the Phase C PCM stream: re-yields every chunk while
 * accumulating it. `onComplete` fires only when the source generator finishes cleanly — an error or
 * an early `return()` (client abort / barge-in) never caches a truncated utterance, and a body that
 * outgrows `maxCaptureBytes` streams through uncaptured.
 */
export async function* captureGeneratorForCache<T extends { type: string }>(
  source: AsyncGenerator<T>,
  maxCaptureBytes: number,
  onComplete: (body: Buffer) => void,
): AsyncGenerator<T> {
  let chunks: Buffer[] = [];
  let captured = 0;
  let overflow = false;
  let completed = false;

  try {
    for await (const event of source) {
      if (event.type === 'chunk' && !overflow) {
        const audio = (event as unknown as { audio: Buffer }).audio;
        captured += audio.byteLength;
        if (captured > maxCaptureBytes) {
          overflow = true;
          chunks = [];
        } else {
          chunks.push(audio);
        }
      }
      yield event;
    }
    completed = true;
  } finally {
    if (completed && !overflow && chunks.length > 0) onComplete(Buffer.concat(chunks));
    // Propagate an early consumer return() so the source's own finally (WS cancel frame) runs.
    if (!completed) await source.return(undefined as never).catch(() => {});
  }
}

export const ttsCache = createTtsCache({
  ttlMs: config.AI_TTS_CACHE_TTL_MS,
  maxBytes: config.AI_TTS_CACHE_MAX_BYTES,
});
