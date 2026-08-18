import { expect, test } from 'bun:test';
import { config } from '../src/config.js';
import { DeepgramWsClient, buildListenUrl, type DeepgramSocket } from '../src/services/ai/adapters/deepgram-ws.js';
import { DeepgramAdapter } from '../src/services/ai/adapters/deepgram.adapter.js';
import type { AiTranscriptEvent } from '../src/services/ai/contracts.js';
import { AiProviderError } from '../src/services/ai/contracts.js';

// Like cartesia-ws-client.test.ts, the socket client is exercised through an injected factory: tests
// emit provider frames and assert what the client sends, yields and fails with. No key, no network.

class FakeSocket implements DeepgramSocket {
  sentText: string[] = [];
  sentBinary: number[] = [];
  closed = false;
  private listeners = new Map<string, ((event: unknown) => void)[]>();

  constructor(public url: string, public headers: Record<string, string>) {}

  send(data: string | ArrayBufferView): void {
    if (typeof data === 'string') this.sentText.push(data);
    else this.sentBinary.push(data.byteLength);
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

  message(frame: Record<string, unknown>): void {
    this.emit('message', { data: JSON.stringify(frame) });
  }
}

function harness() {
  const sockets: FakeSocket[] = [];
  const client = new DeepgramWsClient((url, headers) => {
    const socket = new FakeSocket(url, headers);
    sockets.push(socket);
    return socket;
  });
  return { client, sockets };
}

function results(
  transcript: string,
  extra: Record<string, unknown> = {},
  words?: { start?: number }[],
) {
  return { type: 'Results', channel: { alternatives: [{ transcript, words }] }, ...extra };
}

async function collect(events: AsyncGenerator<AiTranscriptEvent>): Promise<AiTranscriptEvent[]> {
  const out: AiTranscriptEvent[] = [];
  for await (const event of events) out.push(event);
  return out;
}

test('the connect URL carries the streaming parameters and never the key', () => {
  const url = buildListenUrl({ model: 'nova-3', language: 'uk' });
  const params = new URL(url).searchParams;

  expect(params.get('model')).toBe('nova-3');
  expect(params.get('language')).toBe('uk');
  // UtteranceEnd — the noisy-room fallback — is not emitted without interim results.
  expect(params.get('interim_results')).toBe('true');
  expect(params.get('endpointing')).toBe(String(config.AI_DEEPGRAM_ENDPOINTING_MS));
  expect(params.get('utterance_end_ms')).toBe(String(config.AI_DEEPGRAM_UTTERANCE_END_MS));
  // Containerized webm/opus is auto-detected. Naming an encoding makes Deepgram read Opus frames as
  // raw PCM and return confident nonsense.
  expect(params.has('encoding')).toBe(false);
  expect(params.has('sample_rate')).toBe(false);
});

test('the API key travels in a header, not the URL (E8)', () => {
  const { client, sockets } = harness();
  client.open('secret-key', { model: 'nova-3' });

  expect(sockets[0].headers.Authorization).toBe('Token secret-key');
  expect(sockets[0].url).not.toContain('secret-key');
});

test('audio sent before the handshake is buffered, not dropped', () => {
  const { client, sockets } = harness();
  const session = client.open('k', { model: 'nova-3' });
  const socket = sockets[0];

  // MediaRecorder fires its first timeslice ~100 ms in, which can beat the upgrade. Dropping it
  // would clip the first word of the utterance.
  session.send(Buffer.alloc(64));
  expect(socket.sentBinary).toEqual([]);

  socket.emit('open');
  expect(socket.sentBinary).toEqual([64]);

  session.send(Buffer.alloc(32));
  expect(socket.sentBinary).toEqual([64, 32]);
});

test('interim, final and speech_final frames map to transcript events', async () => {
  const { client, sockets } = harness();
  const session = client.open('k', { model: 'nova-3' });
  const socket = sockets[0];
  socket.emit('open');

  socket.message(results('thanks for', { is_final: false }));
  socket.message(results('thanks for taking', { is_final: true, speech_final: false }));
  socket.message({ type: 'UtteranceEnd', last_word_end: 1.5 });
  socket.message(results('my call', { is_final: true, speech_final: true }));

  session.finish();
  socket.emit('close');

  expect(await collect(session.events)).toEqual([
    { type: 'interim', text: 'thanks for' },
    { type: 'final', text: 'thanks for taking', speechFinal: false },
    { type: 'utteranceEnd' },
    { type: 'final', text: 'my call', speechFinal: true },
  ]);
});

test('a final carries where it ends on the audio timeline, when the provider says', async () => {
  const { client, sockets } = harness();
  const session = client.open('k', { model: 'nova-3' });
  const socket = sockets[0];
  socket.emit('open');

  // start + duration is what separates transcription lag from the speaker's own pauses; without it
  // the route can only report wall clock, which is how a 5 256 ms reading came to look like latency.
  // The segment opens at 0.5 s and the first word is spoken at 1.1 s — the gap is the lead-in the
  // capture had, and the two numbers must not be confused. Reading the segment's own start was the
  // 2026-08-18 mistake: the first segment of a session begins at 0 whatever preceded the speech, so
  // it reported "no lead-in" on every turn including ones with a deliberate second of silence.
  socket.message(
    results('thanks for taking', { is_final: true, speech_final: false, start: 0.5, duration: 1.25 }, [{ start: 1.1 }]),
  );
  // A frame with no timing at all must not invent one — the route treats undefined as "no figure".
  socket.message(results('my call', { is_final: true, speech_final: true }));

  session.finish();
  socket.emit('close');

  expect(await collect(session.events)).toEqual([
    { type: 'final', text: 'thanks for taking', speechFinal: false, audioStartSec: 1.1, audioEndSec: 1.75 },
    { type: 'final', text: 'my call', speechFinal: true, audioStartSec: undefined, audioEndSec: undefined },
  ]);
});

test('an empty final is dropped unless it carries speech_final', async () => {
  const { client, sockets } = harness();
  const session = client.open('k', { model: 'nova-3' });
  const socket = sockets[0];
  socket.emit('open');

  // Deepgram acknowledges silence with empty finals; pushing them would blank the live transcript
  // the rep is reading mid-sentence.
  socket.message(results('', { is_final: true, speech_final: false }));
  socket.message(results('', { is_final: true, speech_final: true }));

  session.finish();
  socket.emit('close');

  expect(await collect(session.events)).toEqual([{ type: 'final', text: '', speechFinal: true }]);
});

test('finish() half-closes so the provider flushes the end of the turn', () => {
  const { client, sockets } = harness();
  const session = client.open('k', { model: 'nova-3' });
  const socket = sockets[0];
  socket.emit('open');

  session.finish();

  // CloseStream, not socket.close() — closing outright discards the last segment.
  expect(socket.sentText.map((s) => JSON.parse(s) as Record<string, unknown>)).toEqual([{ type: 'CloseStream' }]);
  expect(socket.closed).toBe(false);
});

test('a close after finish() ends the stream cleanly; an unexpected one fails it', async () => {
  const clean = harness();
  const finished = clean.client.open('k', { model: 'nova-3' });
  clean.sockets[0].emit('open');
  finished.finish();
  clean.sockets[0].emit('close');
  expect(await collect(finished.events)).toEqual([]);

  const lost = harness();
  const dropped = lost.client.open('k', { model: 'nova-3' });
  lost.sockets[0].emit('open');
  lost.sockets[0].emit('close');
  await expect(collect(dropped.events)).rejects.toThrow(AiProviderError);
});

test('a 401 on the upgrade surfaces as AI_PROVIDER_AUTH_FAILED', async () => {
  const { client, sockets } = harness();
  const session = client.open('bad-key', { model: 'nova-3' });
  sockets[0].emit('error', new Error('Unexpected server response: 401'));

  // Distinguishable from a transient outage: a bad key is permanent until someone fixes it, and the
  // facade busts the credential cache on this code.
  await expect(collect(session.events)).rejects.toMatchObject({ code: 'AI_PROVIDER_AUTH_FAILED' });
});

test('a socket constructor throw becomes a pre-failed stream, not a raw throw (E6)', async () => {
  const client = new DeepgramWsClient(() => {
    throw new TypeError('Invalid header value: Token bad\nkey');
  });

  // E6: the constructor throws synchronously on a malformed header, which used to escape the
  // facade's AiProviderError guard and become an HTTP 500.
  const session = client.open('bad\nkey', { model: 'nova-3' });
  await expect(collect(session.events)).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED' });
  expect(() => session.send(Buffer.alloc(4))).not.toThrow();
});

test('the adapter reports only the transcription capability and reuses the socket client', () => {
  const { client, sockets } = harness();
  const adapter = new DeepgramAdapter(fetch, client);

  expect(adapter.id).toBe('deepgram');
  expect([...adapter.capabilities]).toEqual(['transcription']);

  adapter.transcribeStream({ apiKey: 'k' }, { model: 'nova-3', language: 'ru' });
  expect(new URL(sockets[0].url).searchParams.get('language')).toBe('ru');
});

test('the prerecorded seam posts the container body and reads the first alternative', async () => {
  let seen: { url: string; init: RequestInit } | null = null;
  const adapter = new DeepgramAdapter((async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: 'hello there' }] }] } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch);

  const result = await adapter.transcribe({ apiKey: 'k' }, Buffer.alloc(64), 'audio.webm', { model: 'nova-3', language: 'de' });

  expect(result).toEqual({ text: 'hello there', model: 'nova-3', provider: 'deepgram' });
  const call = seen as unknown as { url: string; init: RequestInit };
  expect(call.url).toContain('/listen?');
  expect(new URL(call.url).searchParams.get('language')).toBe('de');
  expect((call.init.headers as Record<string, string>).Authorization).toBe('Token k');
});

test('a rejected prerecorded key is an auth failure, not a generic one', async () => {
  const adapter = new DeepgramAdapter((async () => new Response('nope', { status: 401 })) as unknown as typeof fetch);

  await expect(
    adapter.transcribe({ apiKey: 'k' }, Buffer.alloc(64), 'audio.webm', { model: 'nova-3' }),
  ).rejects.toMatchObject({ code: 'AI_PROVIDER_AUTH_FAILED' });
});

test('keyterms ride the URL one parameter each, never comma-joined', () => {
  // Keyterm Prompting processes each occurrence separately; a separator would become part of the
  // term. These are the proper nouns a general model mangles — the prod calls of 2026-08-10 turned
  // "ШІ" into "шиї" and spelled a company name phonetically.
  const url = new URL(buildListenUrl({ model: 'nova-3', language: 'uk', keyterms: ['Neurobound', 'VP of Sales'] }));

  expect(url.searchParams.getAll('keyterm')).toEqual(['Neurobound', 'VP of Sales']);
  expect(url.searchParams.get('language')).toBe('uk');
});

test('a call with no keyterms sends none', () => {
  const url = new URL(buildListenUrl({ model: 'nova-3', language: 'en' }));

  expect(url.searchParams.has('keyterm')).toBe(false);
});
