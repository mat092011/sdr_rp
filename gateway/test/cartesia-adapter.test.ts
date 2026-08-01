import { afterEach, expect, test } from 'bun:test';
import { config } from '../src/config.js';
import { CartesiaAdapter } from '../src/services/ai/adapters/cartesia.adapter.js';
import type { CartesiaWsClient } from '../src/services/ai/adapters/cartesia-ws.js';
import type { AiSpeechStreamEvent } from '../src/services/ai/contracts.js';
import { cartesiaSpeechConfig } from '../src/services/ai/ai-api.service.js';

// The adapter reads its default voice from config at call time; set it for the success cases and clear
// it back afterward so the "missing voice" case still exercises the unconfigured path.
const originalVoiceId = config.AI_CARTESIA_VOICE_ID;
afterEach(() => {
  config.AI_CARTESIA_VOICE_ID = originalVoiceId;
});

function mp3Response() {
  // A body string yields a non-null ReadableStream body — enough to assert pass-through + framing.
  return new Response('ID3-mp3-bytes', { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
}

test('Cartesia adapter posts a well-formed /tts/bytes MP3 request and returns the byte stream', async () => {
  config.AI_CARTESIA_VOICE_ID = 'voice-uuid-1';
  let requestUrl: string | undefined;
  let requestHeaders: Headers | undefined;
  let requestBody: Record<string, unknown> | undefined;
  const fetchImpl: typeof fetch = async (input, init) => {
    requestUrl = typeof input === 'string' ? input : input.toString();
    requestHeaders = new Headers(init?.headers);
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mp3Response();
  };

  const result = await new CartesiaAdapter(fetchImpl).synthesizeSpeech!(
    { apiKey: 'cartesia-key' },
    'Hello there.',
    { model: 'sonic-3.5', voice: 'nova', instructions: cartesiaSpeechConfig('friendly', 1) },
  );

  expect(requestUrl).toBe(`${config.AI_CARTESIA_BASE_URL}/tts/bytes`);
  expect(requestHeaders?.get('X-API-Key')).toBe('cartesia-key');
  expect(requestHeaders?.get('Cartesia-Version')).toBe(config.AI_CARTESIA_VERSION);
  expect(requestBody?.model_id).toBe('sonic-3.5');
  expect(requestBody?.transcript).toBe('Hello there.');
  expect(requestBody?.voice).toEqual({ mode: 'id', id: 'voice-uuid-1' });
  expect(requestBody?.output_format).toEqual({
    container: 'mp3',
    sample_rate: config.AI_CARTESIA_SAMPLE_RATE,
    bit_rate: config.AI_CARTESIA_BIT_RATE,
  });
  expect(requestBody?.language).toBe(config.AI_CARTESIA_LANGUAGE);
  // friendly × difficulty 1 → { emotion: 'content', speed: 0.95 } parsed from the opaque instructions.
  expect(requestBody?.generation_config).toEqual({ emotion: 'content', speed: 0.95 });

  const chunks: Buffer[] = [];
  for await (const chunk of result.stream as AsyncIterable<Buffer>) chunks.push(Buffer.from(chunk));
  expect(Buffer.concat(chunks).toString()).toBe('ID3-mp3-bytes');
  expect(result).toMatchObject({ model: 'sonic-3.5', provider: 'cartesia' });
});

test('Cartesia adapter uses the per-request voiceId + language over the config defaults', async () => {
  config.AI_CARTESIA_VOICE_ID = 'config-default-voice';
  let requestBody: Record<string, unknown> | undefined;
  const fetchImpl: typeof fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mp3Response();
  };

  await new CartesiaAdapter(fetchImpl).synthesizeSpeech!(
    { apiKey: 'cartesia-key' },
    'Hallo.',
    { model: 'sonic-3.5', voice: 'nova', voiceId: 'persona-voice-de', language: 'de' },
  );

  expect(requestBody?.voice).toEqual({ mode: 'id', id: 'persona-voice-de' });
  expect(requestBody?.language).toBe('de');
});

test('Cartesia adapter falls back to the config voice/language when the request omits them', async () => {
  config.AI_CARTESIA_VOICE_ID = 'config-default-voice';
  let requestBody: Record<string, unknown> | undefined;
  const fetchImpl: typeof fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mp3Response();
  };

  await new CartesiaAdapter(fetchImpl).synthesizeSpeech!(
    { apiKey: 'cartesia-key' },
    'Hi.',
    { model: 'sonic-3.5', voice: 'nova' },
  );

  expect(requestBody?.voice).toEqual({ mode: 'id', id: 'config-default-voice' });
  expect(requestBody?.language).toBe(config.AI_CARTESIA_LANGUAGE);
});

test('Cartesia adapter omits generation_config when no tone is provided', async () => {
  config.AI_CARTESIA_VOICE_ID = 'voice-uuid-1';
  let requestBody: Record<string, unknown> | undefined;
  const fetchImpl: typeof fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mp3Response();
  };

  await new CartesiaAdapter(fetchImpl).synthesizeSpeech!(
    { apiKey: 'cartesia-key' },
    'No tone.',
    { model: 'sonic-3.5', voice: 'nova', instructions: undefined },
  );
  expect('generation_config' in (requestBody ?? {})).toBe(false);
});

test('Cartesia adapter throws AI_PROVIDER_NOT_CONFIGURED when no voice id is set', async () => {
  config.AI_CARTESIA_VOICE_ID = undefined;
  const fetchImpl: typeof fetch = async () => mp3Response();
  await expect(
    new CartesiaAdapter(fetchImpl).synthesizeSpeech!(
      { apiKey: 'cartesia-key' },
      'Hi.',
      { model: 'sonic-3.5', voice: 'nova' },
    ),
  ).rejects.toMatchObject({ code: 'AI_PROVIDER_NOT_CONFIGURED', provider: 'cartesia' });
});

test('Cartesia adapter maps 401 to AI_PROVIDER_AUTH_FAILED', async () => {
  config.AI_CARTESIA_VOICE_ID = 'voice-uuid-1';
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
  await expect(
    new CartesiaAdapter(fetchImpl).synthesizeSpeech!(
      { apiKey: 'bad-key' },
      'Hi.',
      { model: 'sonic-3.5', voice: 'nova' },
    ),
  ).rejects.toMatchObject({ code: 'AI_PROVIDER_AUTH_FAILED', provider: 'cartesia' });
});

test('Cartesia adapter maps a 500 to AI_PROVIDER_REQUEST_FAILED', async () => {
  config.AI_CARTESIA_VOICE_ID = 'voice-uuid-1';
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ error: 'boom' }), { status: 500 });
  await expect(
    new CartesiaAdapter(fetchImpl).synthesizeSpeech!(
      { apiKey: 'cartesia-key' },
      'Hi.',
      { model: 'sonic-3.5', voice: 'nova' },
    ),
  ).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED', provider: 'cartesia' });
});

// ── Phase C: streamSpeech (WS raw PCM) ──────────────────────────────────────────────────────────

function fakeWsClient() {
  const calls: { apiKey: string; frame: Record<string, unknown> }[] = [];
  const client = {
    async *streamContext(apiKey: string, frame: Record<string, unknown>): AsyncGenerator<AiSpeechStreamEvent> {
      calls.push({ apiKey, frame });
      yield { type: 'chunk', audio: Buffer.from('pcm-bytes') };
      yield { type: 'done' };
    },
  } as unknown as CartesiaWsClient;
  return { client, calls };
}

test('streamSpeech sends a raw pcm_s16le WS frame sharing voice/language/tone with the REST body', async () => {
  config.AI_CARTESIA_VOICE_ID = 'config-default-voice';
  const { client, calls } = fakeWsClient();
  const adapter = new CartesiaAdapter(fetch, client);

  const events: AiSpeechStreamEvent[] = [];
  for await (const event of adapter.streamSpeech!(
    { apiKey: 'key-1' },
    'Guten Tag.',
    { model: 'sonic-3.5', voice: 'nova', voiceId: 'persona-voice-de', language: 'de', instructions: cartesiaSpeechConfig('busy', 3) },
  )) {
    events.push(event);
  }

  expect(calls).toHaveLength(1);
  expect(calls[0].apiKey).toBe('key-1');
  expect(calls[0].frame).toMatchObject({
    model_id: 'sonic-3.5',
    transcript: 'Guten Tag.',
    voice: { mode: 'id', id: 'persona-voice-de' },
    language: 'de',
    continue: false,
    output_format: { container: 'raw', encoding: 'pcm_s16le', sample_rate: config.AI_CARTESIA_SAMPLE_RATE },
    generation_config: { emotion: 'neutral', speed: 1.1 },
  });
  expect(typeof calls[0].frame.context_id).toBe('string');
  expect((calls[0].frame.context_id as string).length).toBeGreaterThan(0);
  expect(events).toEqual([{ type: 'chunk', audio: Buffer.from('pcm-bytes') }, { type: 'done' }]);
});

test('streamSpeech falls back to the config voice and throws AI_PROVIDER_NOT_CONFIGURED without one', async () => {
  config.AI_CARTESIA_VOICE_ID = 'config-default-voice';
  const { client, calls } = fakeWsClient();
  const adapter = new CartesiaAdapter(fetch, client);
  for await (const _ of adapter.streamSpeech!({ apiKey: 'k' }, 'Hi.', { model: 'sonic-3.5', voice: 'nova' })) {
    void _;
  }
  expect(calls[0].frame.voice).toEqual({ mode: 'id', id: 'config-default-voice' });

  config.AI_CARTESIA_VOICE_ID = undefined;
  const gen = adapter.streamSpeech!({ apiKey: 'k' }, 'Hi.', { model: 'sonic-3.5', voice: 'nova' });
  await expect(gen.next()).rejects.toMatchObject({ code: 'AI_PROVIDER_NOT_CONFIGURED', provider: 'cartesia' });
});

test('cartesiaSpeechConfig maps persona × difficulty and returns undefined when unset', () => {
  expect(cartesiaSpeechConfig('skeptical', 3)).toBe(JSON.stringify({ emotion: 'neutral', speed: 1.1 }));
  expect(cartesiaSpeechConfig('champion', 2)).toBe(JSON.stringify({ emotion: 'content', speed: 1.0 }));
  expect(cartesiaSpeechConfig(undefined, 2)).toBeUndefined();
  expect(cartesiaSpeechConfig('friendly', undefined)).toBeUndefined();
});

// E8: verifyCredentials proves a candidate key before it is stored. It runs the production synthesis
// path on purpose — that is the capability the key is used for, and the one that broke silently.
test('verifyCredentials resolves when the provider accepts the key', async () => {
  config.AI_CARTESIA_VOICE_ID = 'voice-uuid-1';
  let calledUrl: string | undefined;
  const fetchImpl: typeof fetch = async (input) => {
    calledUrl = typeof input === 'string' ? input : input.toString();
    return mp3Response();
  };

  await new CartesiaAdapter(fetchImpl).verifyCredentials!({ apiKey: 'cartesia-key' });
  expect(calledUrl).toBe(`${config.AI_CARTESIA_BASE_URL}/tts/bytes`);
});

test('verifyCredentials rejects with AI_PROVIDER_AUTH_FAILED on a refused key', async () => {
  config.AI_CARTESIA_VOICE_ID = 'voice-uuid-1';
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });

  await expect(
    new CartesiaAdapter(fetchImpl).verifyCredentials!({ apiKey: 'bad-key' }),
  ).rejects.toMatchObject({ code: 'AI_PROVIDER_AUTH_FAILED', provider: 'cartesia' });
});

test('a provider error body never carries the key into the log or the cause', async () => {
  config.AI_CARTESIA_VOICE_ID = 'voice-uuid-1';
  const key = 'sk_car_1a2b3c4d5e6f7g8h9i0j';
  const fetchImpl: typeof fetch = async () =>
    new Response(`Header 'X-API-Key' has invalid value: '${key} '`, { status: 400 });

  const error = await new CartesiaAdapter(fetchImpl)
    .synthesizeSpeech!({ apiKey: `${key} ` }, 'Hi.', { model: 'sonic-3.5', voice: 'nova' })
    .then(() => null, (e: unknown) => e as { cause?: unknown });

  expect(String(error?.cause)).not.toContain('sk_car_');
  expect(String(error?.cause)).toContain('[REDACTED]');
});
