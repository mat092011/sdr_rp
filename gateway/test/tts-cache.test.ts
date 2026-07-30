import { describe, expect, setSystemTime, test } from 'bun:test';
import { Readable } from 'node:stream';
import { createTtsCache, captureForCache, ttsCacheKey } from '../src/services/ai/tts-cache.js';

describe('ttsCacheKey', () => {
  test('varies on each component and distinguishes undefined instructions', () => {
    const base = ttsCacheKey('hello', 'nova', 'warm tone', 'gpt-4o-mini-tts', 'openai', 'mp3');
    expect(ttsCacheKey('hello', 'nova', 'warm tone', 'gpt-4o-mini-tts', 'openai', 'mp3')).toBe(base);
    expect(ttsCacheKey('hello!', 'nova', 'warm tone', 'gpt-4o-mini-tts', 'openai', 'mp3')).not.toBe(base);
    expect(ttsCacheKey('hello', 'onyx', 'warm tone', 'gpt-4o-mini-tts', 'openai', 'mp3')).not.toBe(base);
    expect(ttsCacheKey('hello', 'nova', 'flat tone', 'gpt-4o-mini-tts', 'openai', 'mp3')).not.toBe(base);
    expect(ttsCacheKey('hello', 'nova', 'warm tone', 'tts-1', 'openai', 'mp3')).not.toBe(base);
    expect(ttsCacheKey('hello', 'nova', undefined, 'gpt-4o-mini-tts', 'openai', 'mp3')).not.toBe(base);
  });

  test('varies on provider and output format so engines never collide', () => {
    const openai = ttsCacheKey('hello', 'nova', 'warm tone', 'sonic-3.5', 'openai', 'mp3');
    // Same text/voice/instructions/model but a different provider must not share the cache entry.
    expect(ttsCacheKey('hello', 'nova', 'warm tone', 'sonic-3.5', 'cartesia', 'mp3')).not.toBe(openai);
    // Same everything but a different output format must not share the entry either.
    expect(ttsCacheKey('hello', 'nova', 'warm tone', 'sonic-3.5', 'openai', 'pcm')).not.toBe(openai);
  });
});

describe('createTtsCache', () => {
  test('round-trips a body and reports size', () => {
    const cache = createTtsCache({ ttlMs: 60_000, maxBytes: 1024 });
    expect(cache.get('a')).toBeUndefined();
    cache.set('a', Buffer.from('audio-a'));
    expect(cache.get('a')?.toString()).toBe('audio-a');
    expect(cache.sizeBytes).toBe(7);
    expect(cache.entryCount).toBe(1);
  });

  test('expires entries after the TTL', () => {
    try {
      const cache = createTtsCache({ ttlMs: 1000, maxBytes: 1024 });
      setSystemTime(new Date('2026-07-17T12:00:00Z'));
      cache.set('a', Buffer.from('audio-a'));
      setSystemTime(new Date('2026-07-17T12:00:00.999Z'));
      expect(cache.get('a')).toBeDefined();
      setSystemTime(new Date('2026-07-17T12:00:01.001Z'));
      expect(cache.get('a')).toBeUndefined();
      expect(cache.sizeBytes).toBe(0);
    } finally {
      setSystemTime();
    }
  });

  test('evicts oldest entries to stay under maxBytes', () => {
    const cache = createTtsCache({ ttlMs: 60_000, maxBytes: 10 });
    cache.set('a', Buffer.from('aaaa'));
    cache.set('b', Buffer.from('bbbb'));
    cache.set('c', Buffer.from('cccc')); // 12 bytes total → evict 'a'
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBeDefined();
    expect(cache.get('c')).toBeDefined();
    expect(cache.sizeBytes).toBe(8);
  });

  test('get refreshes LRU recency', () => {
    const cache = createTtsCache({ ttlMs: 60_000, maxBytes: 10 });
    cache.set('a', Buffer.from('aaaa'));
    cache.set('b', Buffer.from('bbbb'));
    cache.get('a'); // touch → 'b' is now the oldest
    cache.set('c', Buffer.from('cccc'));
    expect(cache.get('a')).toBeDefined();
    expect(cache.get('b')).toBeUndefined();
  });

  test('ignores bodies larger than maxBytes and a zero TTL disables writes', () => {
    const cache = createTtsCache({ ttlMs: 60_000, maxBytes: 4 });
    cache.set('big', Buffer.from('too large'));
    expect(cache.entryCount).toBe(0);
    const disabled = createTtsCache({ ttlMs: 0, maxBytes: 1024 });
    disabled.set('a', Buffer.from('x'));
    expect(disabled.entryCount).toBe(0);
  });
});

async function drain(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream as AsyncIterable<Buffer>) chunks.push(chunk);
  return Buffer.concat(chunks);
}

describe('captureForCache', () => {
  test('passes a web ReadableStream through byte-identical and captures on clean end', async () => {
    const parts = [Buffer.from('one-'), Buffer.from('two-'), Buffer.from('three')];
    const web = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of parts) controller.enqueue(part);
        controller.close();
      },
    });
    let captured: Buffer | undefined;
    const out = captureForCache(web as unknown as NodeJS.ReadableStream, 1024, (body) => {
      captured = body;
    });
    const received = await drain(out);
    expect(received.toString()).toBe('one-two-three');
    expect(captured?.toString()).toBe('one-two-three');
  });

  test('never fires onComplete when the source errors mid-stream', async () => {
    const web = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Buffer.from('partial'));
        controller.error(new Error('upstream died'));
      },
    });
    let completed = false;
    const out = captureForCache(web as unknown as NodeJS.ReadableStream, 1024, () => {
      completed = true;
    });
    await expect(drain(out)).rejects.toThrow('upstream died');
    expect(completed).toBe(false);
  });

  test('passes through but does not capture bodies over maxCaptureBytes', async () => {
    const web = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Buffer.from('0123456789'));
        controller.enqueue(Buffer.from('overflow'));
        controller.close();
      },
    });
    let completed = false;
    const out = captureForCache(web as unknown as NodeJS.ReadableStream, 10, () => {
      completed = true;
    });
    const received = await drain(out);
    expect(received.toString()).toBe('0123456789overflow');
    expect(completed).toBe(false);
  });

  test('supports Node readables', async () => {
    const node = Readable.from([Buffer.from('node-'), Buffer.from('bytes')]);
    let captured: Buffer | undefined;
    const out = captureForCache(node, 1024, (body) => {
      captured = body;
    });
    const received = await drain(out);
    expect(received.toString()).toBe('node-bytes');
    expect(captured?.toString()).toBe('node-bytes');
  });
});
