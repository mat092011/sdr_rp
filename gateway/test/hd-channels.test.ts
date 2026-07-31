import { afterEach, expect, test } from 'bun:test';
import { config } from '../src/config.js';
import { decideEngine, hdConcurrency, resolveSessionEngine } from '../src/services/train/hd-channels.service.js';
import { ttsRequestSchema } from '../src/routes/ai/tts.js';

// Phase E — the admission policy and the "the client cannot choose the engine" contract. The parts that
// touch Postgres (the advisory-locked reserve, the heartbeat) are exercised by the live acceptance tests;
// everything decision-shaped is pure on purpose so it can be pinned down here.

const originalDefault = config.AI_HD_AUDIO_DEFAULT_CONCURRENCY;
afterEach(() => {
  config.AI_HD_AUDIO_DEFAULT_CONCURRENCY = originalDefault;
});

test('decideEngine admits to HD only while channels are free', () => {
  const base = { cap: 15, hdEngineActive: true, wantsHd: true };
  expect(decideEngine({ ...base, hdInUse: 0 })).toBe('cartesia');
  expect(decideEngine({ ...base, hdInUse: 14 })).toBe('cartesia');
  // The 16th concurrent call on a 15-channel account is the one that would have failed outright.
  expect(decideEngine({ ...base, hdInUse: 15 })).toBe('openai');
  expect(decideEngine({ ...base, hdInUse: 40 })).toBe('openai');
});

test('decideEngine pins Standard when the deployment is not on the HD engine', () => {
  // AI_TTS_PROVIDER=openai: there is no HD engine to admit anyone to, cap notwithstanding.
  expect(decideEngine({ hdInUse: 0, cap: 15, hdEngineActive: false, wantsHd: true })).toBe('openai');
});

test('decideEngine pins Standard for a call that does not want an HD channel', () => {
  // The Realtime lane speaks through OpenAI's speech-to-speech model and never calls /ai/tts, so it must
  // not consume a channel even when the deployment runs Cartesia.
  expect(decideEngine({ hdInUse: 0, cap: 15, hdEngineActive: true, wantsHd: false })).toBe('openai');
});

test('decideEngine with a zero cap sends everyone to Standard', () => {
  // The deterministic "all channels busy" setting used to exercise overflow without 15 real calls.
  expect(decideEngine({ hdInUse: 0, cap: 0, hdEngineActive: true, wantsHd: true })).toBe('openai');
});

test('hdConcurrency prefers the tenant setting over the platform default', () => {
  config.AI_HD_AUDIO_DEFAULT_CONCURRENCY = 15;
  expect(hdConcurrency({ settings: { hdAudio: { concurrency: 2 } } })).toBe(2);
  expect(hdConcurrency({ settings: { hdAudio: { concurrency: 0 } } })).toBe(0);
});

test('hdConcurrency falls back to the default for absent or malformed settings', () => {
  config.AI_HD_AUDIO_DEFAULT_CONCURRENCY = 15;
  expect(hdConcurrency({ settings: {} })).toBe(15);
  expect(hdConcurrency({ settings: { hdAudio: {} } })).toBe(15);
  // Hand-edited jsonb is unvalidated on the way in, so nonsense must degrade to the default rather than
  // producing NaN comparisons that would admit every call.
  expect(hdConcurrency({ settings: { hdAudio: { concurrency: -1 } } })).toBe(15);
  expect(hdConcurrency({ settings: { hdAudio: { concurrency: 2.5 } } })).toBe(15);
  expect(hdConcurrency({ settings: { hdAudio: { concurrency: 'many' as unknown as number } } })).toBe(15);
});

test('resolveSessionEngine without a session id resolves to the global engine (no database access)', async () => {
  // Asset generation and pre-Phase-E clients send no callSessionId; they must keep working untouched —
  // and must not cost a query. A DB round trip here would throw, since no pool is configured in tests.
  expect(await resolveSessionEngine('tenant-1', 'user-1', undefined)).toBeUndefined();
});

test('the TTS request schema accepts a call session id and strips any client-supplied engine', () => {
  const parsed = ttsRequestSchema.parse({
    text: 'Hello there.',
    language: 'en',
    callSessionId: '11111111-2222-3333-4444-555555555555',
    // A client trying to promote itself onto the HD engine past the cap.
    engine: 'cartesia',
    ttsEngine: 'cartesia',
  });

  expect(parsed.callSessionId).toBe('11111111-2222-3333-4444-555555555555');
  expect(parsed).not.toHaveProperty('engine');
  expect(parsed).not.toHaveProperty('ttsEngine');
});

test('the TTS request schema rejects a malformed call session id', () => {
  expect(() => ttsRequestSchema.parse({ text: 'Hi.', language: 'en', callSessionId: 'not-a-uuid' })).toThrow();
});
