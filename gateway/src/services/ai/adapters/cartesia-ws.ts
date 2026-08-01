import { config } from '../../../config.js';
import { logger } from '../../../lib/logger.js';
import { redactSecrets } from '../../../lib/redact.js';
import type { AiSpeechStreamEvent } from '../contracts.js';
import { AiProviderError } from '../contracts.js';

// Cartesia TTS WebSocket client (Phase C). One persistent socket per API key; each utterance is its
// own `context_id` sent whole (`continue: false`), so frames demultiplex by context. Hand-rolled on
// the runtime's native WebSocket instead of @cartesia/cartesia-js: the protocol is a handful of JSON
// frames, and the SDK would add a Stainless dependency (plus `ws`) to the hot path for no gain.
//
// Failure model: a lost socket fails every in-flight context with AiProviderError and drops the
// connection entry — the *next* request reconnects lazily. There is no in-flight retry here; the
// facade's Standard-engine fallback owns the failed sentence.

export interface CartesiaSocket {
  send(data: string): void;
  close(): void;
  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: (event: never) => void): void;
}

export type CartesiaSocketFactory = (url: string, headers: Record<string, string>) => CartesiaSocket;

// Bun's native WebSocket accepts a nonstandard `{ headers }` options bag, which keeps the API key out
// of the URL. If a runtime ever drops it, the documented fallback is the `api_key` query parameter.
const defaultSocketFactory: CartesiaSocketFactory = (url, headers) =>
  new WebSocket(url, { headers } as unknown as string[]) as unknown as CartesiaSocket;

// Socket errors arrive as raw runtime objects (E8: a malformed key makes the constructor quote the key
// back). Nothing on the WS path reads a structured cause, so flatten to a scrubbed string — unlike the
// OpenAI adapters, where `cause.status` drives the credential-cache bust and must survive.
function redactCause(cause: unknown, apiKey: string): unknown {
  if (cause === undefined || cause === null) return cause;
  const text = cause instanceof Error ? cause.message : String(cause);
  return redactSecrets(text, apiKey);
}

// Bridges the socket's push events into the pull-based AsyncGenerator the adapter exposes.
class EventQueue<T> {
  private buffer: T[] = [];
  private waiter: { resolve: (r: IteratorResult<T, void>) => void; reject: (e: unknown) => void } | null = null;
  private ended = false;
  private failure: unknown = null;

  push(value: T): void {
    if (this.ended || this.failure !== null) return;
    if (this.waiter) {
      const { resolve } = this.waiter;
      this.waiter = null;
      resolve({ value, done: false });
    } else {
      this.buffer.push(value);
    }
  }

  end(): void {
    if (this.ended || this.failure !== null) return;
    this.ended = true;
    if (this.waiter) {
      const { resolve } = this.waiter;
      this.waiter = null;
      resolve({ value: undefined, done: true });
    }
  }

  fail(error: unknown): void {
    if (this.ended || this.failure !== null) return;
    this.failure = error;
    if (this.waiter) {
      const { reject } = this.waiter;
      this.waiter = null;
      reject(error);
    }
  }

  next(): Promise<IteratorResult<T, void>> {
    if (this.buffer.length > 0) return Promise.resolve({ value: this.buffer.shift() as T, done: false });
    if (this.failure !== null) return Promise.reject(this.failure);
    if (this.ended) return Promise.resolve({ value: undefined, done: true });
    return new Promise((resolve, reject) => {
      this.waiter = { resolve, reject };
    });
  }
}

interface ContextState {
  queue: EventQueue<AiSpeechStreamEvent>;
  ttfbTimer?: ReturnType<typeof setTimeout>;
  // True once the server delivered `done` or `error` — no cancel frame is owed for this context.
  finished: boolean;
}

interface Connection {
  key: string;
  socket: CartesiaSocket;
  ready: Promise<void>;
  contexts: Map<string, ContextState>;
  idleTimer?: ReturnType<typeof setTimeout>;
  closed: boolean;
}

function wsFailure(status: number | undefined, cause: unknown): AiProviderError {
  if (status === 401 || status === 403) {
    return new AiProviderError('AI_PROVIDER_AUTH_FAILED', 'The AI provider rejected the configured API key.', 'cartesia', cause);
  }
  return new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The Cartesia stream failed.', 'cartesia', cause);
}

export class CartesiaWsClient {
  private connections = new Map<string, Connection>();

  constructor(private readonly socketFactory: CartesiaSocketFactory = defaultSocketFactory) {}

  // Streams one utterance. `frame` is the full Cartesia request frame including `context_id`;
  // early return (client abort / barge-in) sends `{ context_id, cancel: true }` so the US-side
  // synthesis stops instead of silently burning a concurrency slot.
  async *streamContext(apiKey: string, frame: { context_id: string } & Record<string, unknown>): AsyncGenerator<AiSpeechStreamEvent> {
    const contextId = frame.context_id;
    const conn = this.acquire(apiKey);
    const state: ContextState = { queue: new EventQueue(), finished: false };
    conn.contexts.set(contextId, state);
    if (conn.idleTimer) {
      clearTimeout(conn.idleTimer);
      conn.idleTimer = undefined;
    }

    try {
      try {
        await conn.ready;
      } catch (error) {
        throw new AiProviderError(
          'AI_PROVIDER_REQUEST_FAILED',
          'The Cartesia WebSocket connection failed.',
          'cartesia',
          redactCause(error, apiKey),
        );
      }
      conn.socket.send(JSON.stringify(frame));
      state.ttfbTimer = setTimeout(() => {
        // Leave `finished` false: the server may still be synthesizing, so release() must cancel it.
        state.queue.fail(new AiProviderError('AI_PROVIDER_TIMEOUT', 'Timed out waiting for the first Cartesia audio frame.', 'cartesia'));
      }, config.AI_CARTESIA_WS_TTFB_TIMEOUT_MS);

      while (true) {
        const result = await state.queue.next();
        if (result.done) return;
        yield result.value;
      }
    } finally {
      this.release(conn, contextId, state);
    }
  }

  private acquire(apiKey: string): Connection {
    const existing = this.connections.get(apiKey);
    if (existing && !existing.closed) return existing;

    const base = config.AI_CARTESIA_WS_URL ?? `${config.AI_CARTESIA_BASE_URL.replace(/^http/, 'ws')}/tts/websocket`;
    const url = `${base}?cartesia_version=${encodeURIComponent(config.AI_CARTESIA_VERSION)}`;
    // E6: the WebSocket constructor throws *synchronously* on a bad header value, and `acquire` runs
    // before streamContext's try block, so the raw TypeError escaped the facade's
    // `instanceof AiProviderError` fallback guard and became an HTTP 500 — while the REST path on the
    // same fault degraded to the Standard engine correctly. Caught here rather than by moving the
    // acquire() call inside that try: streamContext's finally dereferences `conn`, which would be
    // undefined, throwing a second error over the first.
    let socket: CartesiaSocket;
    try {
      socket = this.socketFactory(url, { 'X-API-Key': apiKey });
    } catch (error) {
      const message = redactSecrets((error as Error)?.message ?? '', apiKey);
      logger.error({ provider: 'cartesia', message }, 'cartesia-ws socket construction failed');
      throw new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The Cartesia WebSocket connection failed.', 'cartesia', message);
    }
    const conn: Connection = {
      key: apiKey,
      socket,
      ready: Promise.resolve(),
      contexts: new Map(),
      closed: false,
    };
    conn.ready = new Promise<void>((resolve, reject) => {
      socket.addEventListener('open', () => resolve());
      socket.addEventListener('error', ((event: unknown) => reject(event)) as never);
      socket.addEventListener('close', () => reject(new Error('Cartesia WebSocket closed before open')));
    });
    // A pre-open failure with no context awaiting yet must not surface as an unhandled rejection.
    conn.ready.catch(() => {});

    socket.addEventListener('message', ((event: { data: unknown }) => this.handleFrame(conn, event.data)) as never);
    socket.addEventListener('close', () => this.destroy(conn, new Error('Cartesia WebSocket closed')));
    socket.addEventListener('error', ((event: unknown) => this.destroy(conn, event)) as never);

    this.connections.set(apiKey, conn);
    return conn;
  }

  private handleFrame(conn: Connection, raw: unknown): void {
    let frame: Record<string, unknown>;
    try {
      frame = JSON.parse(String(raw)) as Record<string, unknown>;
    } catch {
      logger.warn('cartesia-ws: ignoring non-JSON frame');
      return;
    }
    const contextId = typeof frame.context_id === 'string' ? frame.context_id : undefined;
    if (!contextId) return;
    const state = conn.contexts.get(contextId);
    // Late frames for a cancelled/finished context are expected — drop them.
    if (!state) return;

    if (frame.type === 'error') {
      state.finished = true;
      clearTimeout(state.ttfbTimer);
      const status = typeof frame.status_code === 'number' ? frame.status_code : undefined;
      // E8: the provider-supplied error field is free-form and can quote the credential back.
      const detail = redactSecrets(String(frame.error ?? ''), conn.key);
      logger.error({ provider: 'cartesia', status, error: detail }, 'cartesia-ws stream error');
      state.queue.fail(wsFailure(status, detail));
      return;
    }
    if (typeof frame.data === 'string' && frame.data.length > 0) {
      clearTimeout(state.ttfbTimer);
      state.queue.push({ type: 'chunk', audio: Buffer.from(frame.data, 'base64') });
    }
    if (frame.done === true || frame.type === 'done') {
      state.finished = true;
      clearTimeout(state.ttfbTimer);
      state.queue.push({ type: 'done' });
      state.queue.end();
    }
    // `timestamps` / `phoneme_timestamps` / `flush_done` frames are intentionally ignored.
  }

  private release(conn: Connection, contextId: string, state: ContextState): void {
    clearTimeout(state.ttfbTimer);
    conn.contexts.delete(contextId);
    if (!state.finished && !conn.closed) {
      try {
        conn.socket.send(JSON.stringify({ context_id: contextId, cancel: true }));
      } catch (error) {
        logger.warn({ message: redactSecrets((error as Error)?.message ?? '', conn.key) }, 'cartesia-ws: cancel frame failed');
      }
    }
    if (conn.contexts.size === 0 && !conn.closed) {
      conn.idleTimer = setTimeout(() => this.destroy(conn, undefined), config.AI_CARTESIA_WS_IDLE_CLOSE_MS);
    }
  }

  private destroy(conn: Connection, cause: unknown): void {
    if (conn.closed) return;
    conn.closed = true;
    if (conn.idleTimer) clearTimeout(conn.idleTimer);
    // One scrub covers every caller: the close/error listeners hand us raw socket events.
    const safeCause = redactCause(cause, conn.key);
    for (const state of conn.contexts.values()) {
      clearTimeout(state.ttfbTimer);
      state.finished = true;
      state.queue.fail(new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The Cartesia WebSocket connection was lost.', 'cartesia', safeCause));
    }
    conn.contexts.clear();
    if (this.connections.get(conn.key) === conn) this.connections.delete(conn.key);
    try {
      conn.socket.close();
    } catch {
      // Already closed by the peer.
    }
  }
}

export const cartesiaWs = new CartesiaWsClient();
