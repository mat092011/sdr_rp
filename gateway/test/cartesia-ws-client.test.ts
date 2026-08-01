import { afterEach, expect, test } from 'bun:test';
import { config } from '../src/config.js';
import { CartesiaWsClient, type CartesiaSocket } from '../src/services/ai/adapters/cartesia-ws.js';
import type { AiSpeechStreamEvent } from '../src/services/ai/contracts.js';

// The WS client is exercised through an injected socket factory (mirror of the adapter's injectable
// fetchImpl): tests emit protocol frames and assert what the client sends, yields, and cancels.

const originalTtfbTimeout = config.AI_CARTESIA_WS_TTFB_TIMEOUT_MS;
afterEach(() => {
  config.AI_CARTESIA_WS_TTFB_TIMEOUT_MS = originalTtfbTimeout;
});

class FakeSocket implements CartesiaSocket {
  url: string;
  headers: Record<string, string>;
  sent: string[] = [];
  closed = false;
  private listeners = new Map<string, ((event: unknown) => void)[]>();

  constructor(url: string, headers: Record<string, string>) {
    this.url = url;
    this.headers = headers;
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
  }

  addEventListener(type: string, listener: (event: never) => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(listener as (event: unknown) => void);
    this.listeners.set(type, arr);
  }

  emit(type: string, event: unknown = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  open(): void {
    this.emit('open');
  }

  message(frame: Record<string, unknown>): void {
    this.emit('message', { data: JSON.stringify(frame) });
  }

  sentFrames(): Record<string, unknown>[] {
    return this.sent.map((s) => JSON.parse(s) as Record<string, unknown>);
  }
}

function harness() {
  const sockets: FakeSocket[] = [];
  const client = new CartesiaWsClient((url, headers) => {
    const socket = new FakeSocket(url, headers);
    sockets.push(socket);
    return socket;
  });
  return { client, sockets };
}

function startCollect(gen: AsyncGenerator<AiSpeechStreamEvent>) {
  const events: AiSpeechStreamEvent[] = [];
  const done = (async () => {
    for await (const event of gen) events.push(event);
    return events;
  })();
  return { events, done };
}

const tick = () => Bun.sleep(0);
const b64 = (s: string) => Buffer.from(s).toString('base64');

test('connects with cartesia_version + X-API-Key, sends the request frame verbatim, yields ordered chunks, ends on done', async () => {
  const { client, sockets } = harness();
  const frame = { context_id: 'ctx-1', transcript: 'Hello.', continue: false };
  const pump = startCollect(client.streamContext('key-1', frame));
  await tick();

  const socket = sockets[0];
  expect(socket.url).toContain(`cartesia_version=${encodeURIComponent(config.AI_CARTESIA_VERSION)}`);
  expect(socket.headers['X-API-Key']).toBe('key-1');

  socket.open();
  await tick();
  expect(socket.sentFrames()[0]).toEqual(frame);

  socket.message({ context_id: 'ctx-1', data: b64('AB'), done: false });
  socket.message({ context_id: 'ctx-1', data: b64('CD'), done: true });
  const events = await pump.done;
  expect(events).toEqual([
    { type: 'chunk', audio: Buffer.from('AB') },
    { type: 'chunk', audio: Buffer.from('CD') },
    { type: 'done' },
  ]);
});

test('interleaved frames for two contexts demux to the right generators over one socket', async () => {
  const { client, sockets } = harness();
  const pumpA = startCollect(client.streamContext('key-1', { context_id: 'ctx-a' }));
  const pumpB = startCollect(client.streamContext('key-1', { context_id: 'ctx-b' }));
  await tick();

  expect(sockets).toHaveLength(1);
  const socket = sockets[0];
  socket.open();
  await tick();

  socket.message({ context_id: 'ctx-a', data: b64('a1'), done: false });
  socket.message({ context_id: 'ctx-b', data: b64('b1'), done: false });
  socket.message({ context_id: 'ctx-a', data: b64('a2'), done: true });
  socket.message({ context_id: 'ctx-b', data: b64('b2'), done: true });

  expect(await pumpA.done).toEqual([
    { type: 'chunk', audio: Buffer.from('a1') },
    { type: 'chunk', audio: Buffer.from('a2') },
    { type: 'done' },
  ]);
  expect(await pumpB.done).toEqual([
    { type: 'chunk', audio: Buffer.from('b1') },
    { type: 'chunk', audio: Buffer.from('b2') },
    { type: 'done' },
  ]);
});

test('an error frame with status_code 401 rejects with AI_PROVIDER_AUTH_FAILED', async () => {
  const { client, sockets } = harness();
  const pump = startCollect(client.streamContext('key-1', { context_id: 'ctx-1' }));
  await tick();
  sockets[0].open();
  await tick();

  sockets[0].message({ type: 'error', context_id: 'ctx-1', error: 'bad key', status_code: 401 });
  await expect(pump.done).rejects.toMatchObject({ code: 'AI_PROVIDER_AUTH_FAILED', provider: 'cartesia' });
});

test('early return() sends a cancel frame for the context', async () => {
  const { client, sockets } = harness();
  const gen = client.streamContext('key-1', { context_id: 'ctx-1' });
  const first = gen.next();
  await tick();
  sockets[0].open();
  await tick();
  sockets[0].message({ context_id: 'ctx-1', data: b64('A'), done: false });
  expect((await first).value).toEqual({ type: 'chunk', audio: Buffer.from('A') });

  await gen.return(undefined);
  expect(sockets[0].sentFrames().at(-1)).toEqual({ context_id: 'ctx-1', cancel: true });
});

test('a finished context sends no cancel frame on return', async () => {
  const { client, sockets } = harness();
  const pump = startCollect(client.streamContext('key-1', { context_id: 'ctx-1' }));
  await tick();
  sockets[0].open();
  await tick();
  sockets[0].message({ context_id: 'ctx-1', data: b64('A'), done: true });
  await pump.done;
  expect(sockets[0].sentFrames().filter((f) => f.cancel === true)).toHaveLength(0);
});

test('socket close rejects in-flight contexts and the next request reconnects', async () => {
  const { client, sockets } = harness();
  const pump = startCollect(client.streamContext('key-1', { context_id: 'ctx-1' }));
  await tick();
  sockets[0].open();
  await tick();

  sockets[0].emit('close');
  await expect(pump.done).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED', provider: 'cartesia' });

  const pump2 = startCollect(client.streamContext('key-1', { context_id: 'ctx-2' }));
  await tick();
  expect(sockets).toHaveLength(2);
  sockets[1].open();
  await tick();
  sockets[1].message({ context_id: 'ctx-2', data: b64('B'), done: true });
  expect(await pump2.done).toEqual([{ type: 'chunk', audio: Buffer.from('B') }, { type: 'done' }]);
});

test('a connection failure before open rejects with AI_PROVIDER_REQUEST_FAILED', async () => {
  const { client, sockets } = harness();
  const pump = startCollect(client.streamContext('key-1', { context_id: 'ctx-1' }));
  await tick();
  sockets[0].emit('error', new Error('connect refused'));
  await expect(pump.done).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED', provider: 'cartesia' });
});

test('no first frame within the TTFB budget rejects with AI_PROVIDER_TIMEOUT and cancels the context', async () => {
  config.AI_CARTESIA_WS_TTFB_TIMEOUT_MS = 10;
  const { client, sockets } = harness();
  const pump = startCollect(client.streamContext('key-1', { context_id: 'ctx-1' }));
  await tick();
  sockets[0].open();
  await tick();

  await expect(pump.done).rejects.toMatchObject({ code: 'AI_PROVIDER_TIMEOUT', provider: 'cartesia' });
  // The server may still be synthesizing — the timeout must free the US-side concurrency slot.
  expect(sockets[0].sentFrames().at(-1)).toEqual({ context_id: 'ctx-1', cancel: true });
});

test('frames for unknown contexts and non-JSON frames are ignored', async () => {
  const { client, sockets } = harness();
  const pump = startCollect(client.streamContext('key-1', { context_id: 'ctx-1' }));
  await tick();
  sockets[0].open();
  await tick();

  sockets[0].emit('message', { data: 'not-json' });
  sockets[0].message({ context_id: 'ghost', data: b64('X'), done: true });
  sockets[0].message({ context_id: 'ctx-1', data: b64('A'), done: true });
  expect(await pump.done).toEqual([{ type: 'chunk', audio: Buffer.from('A') }, { type: 'done' }]);
});

// E6: the WebSocket constructor throws synchronously on a malformed key, and `acquire` runs before
// streamContext's try block — so the raw TypeError used to escape the facade's fallback guard and turn
// an HD outage into an HTTP 500, while the REST path degraded to Standard on the identical fault.
test('a synchronously throwing socket constructor becomes AiProviderError, not a raw TypeError', async () => {
  const key = 'sk_car_1a2b3c4d5e6f7g8h9i0j';
  const client = new CartesiaWsClient(() => {
    throw new TypeError(`Header 'X-API-Key' has invalid value: '${key} '`);
  });

  const error = await startCollect(client.streamContext(`${key} `, { context_id: 'ctx-1' })).done
    .then(() => null, (e: unknown) => e as { code?: string; provider?: string; cause?: unknown });

  expect(error?.code).toBe('AI_PROVIDER_REQUEST_FAILED');
  expect(error?.provider).toBe('cartesia');
  expect(error).not.toBeInstanceOf(TypeError);
  // E8 rides along: the constructor quotes the key back, and this cause is what pino would serialize.
  expect(JSON.stringify(error?.cause)).not.toContain('sk_car_');
});

test('a construction failure caches nothing — the next call retries a fresh socket', async () => {
  let attempts = 0;
  const client = new CartesiaWsClient(() => {
    attempts += 1;
    throw new TypeError('Header \'X-API-Key\' has invalid value');
  });

  for (const contextId of ['ctx-1', 'ctx-2']) {
    await startCollect(client.streamContext('key-1', { context_id: contextId })).done.catch(() => {});
  }
  expect(attempts).toBe(2);
});
