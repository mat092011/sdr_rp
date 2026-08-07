import { expect, test } from 'bun:test';
import { PendingAudioRelay, speechFinalLagMsOf } from '../src/routes/ai/transcribe-stream.js';
import type { AiTranscriptEvent, AiTranscriptionStream } from '../src/services/ai/contracts.js';

function fakeSession(): AiTranscriptionStream & { sent: number[]; finished: number; closed: number } {
  const state = {
    sent: [] as number[],
    finished: 0,
    closed: 0,
    send(chunk: Buffer) {
      state.sent.push(chunk.length);
    },
    finish() {
      state.finished += 1;
    },
    close() {
      state.closed += 1;
    },
    events: (async function* () {
      // Never yields; these tests are about what reaches the provider, not what comes back.
    })() as AsyncGenerator<AiTranscriptEvent>,
  };
  return state;
}

// Opening a provider session resolves credentials — a DB read and a decrypt on a cache miss — while
// the browser is already sending. On 2026-08-07 the only staging turn that transcribed nothing was
// the only one whose lookup missed the cache, because chunk 0 (the WebM EBML header) was dropped in
// that window.

test('holds audio until the session opens, then forwards it in order', () => {
  const relay = new PendingAudioRelay();

  expect(relay.receive(Buffer.alloc(1128))).toBe(true);
  expect(relay.receive(Buffer.alloc(64))).toBe(true);

  const session = fakeSession();
  relay.open(session);
  expect(session.sent).toEqual([1128, 64]);

  relay.receive(Buffer.alloc(32));
  expect(session.sent).toEqual([1128, 64, 32]);
});

test('a stop that arrives before the session is held, not lost', () => {
  const relay = new PendingAudioRelay();
  relay.receive(Buffer.alloc(16));
  // Dropping this would strand the turn until the client's finalize timeout, with the provider still
  // holding the last segment.
  relay.finish();

  const session = fakeSession();
  relay.open(session);
  expect(session.sent).toEqual([16]);
  expect(session.finished).toBe(1);
});

test('a session that opens after teardown is closed, not left running', () => {
  const relay = new PendingAudioRelay();
  relay.receive(Buffer.alloc(16));
  relay.close();

  const session = fakeSession();
  relay.open(session);
  expect(session.sent).toEqual([]);
  expect(session.closed).toBe(1);
});

test('refuses to hold more than the cap so a wedged lookup fails the turn', () => {
  const relay = new PendingAudioRelay();
  expect(relay.receive(Buffer.alloc(1024 * 1024))).toBe(true);
  expect(relay.receive(Buffer.alloc(1024 * 1024))).toBe(true);
  expect(relay.receive(Buffer.alloc(1))).toBe(false);
});

// C6a follow-up — the end-of-speech → transcript figure `P2-C6c` is acceptance-tested against.
//
// Its predecessor measured wall clock from session start, so a rep who paused mid-sentence produced a
// 5 256 ms "latency" on the first live call. Correcting against the provider's audio timeline is what
// makes the number mean what its name says.

test('subtracts the audio timeline, so a speaker pause is not counted as latency', () => {
  // 11 s into the session; the segment ends 10.8 s into the audio. The transcript is 200 ms behind.
  expect(speechFinalLagMsOf(11_000, 0, 10.8)).toBe(200);
});

test('a long pause before the last words does not inflate the figure', () => {
  // The rep spoke for 2 s, went quiet, resumed at 9 s and stopped at 10 s. Wall clock would report
  // 10 000 ms; only the 300 ms after the audio ended is latency.
  expect(speechFinalLagMsOf(10_300, 0, 10)).toBe(300);
});

test('clamps at zero rather than reporting a negative latency', () => {
  // The first timeslice carries audio recorded before the gateway received it, which biases the
  // figure low by up to one slice. A negative reading would look like a broken metric.
  expect(speechFinalLagMsOf(1_000, 0, 1.2)).toBe(0);
});

test('reports nothing when the provider sent no timeline', () => {
  expect(speechFinalLagMsOf(5_000, 0, undefined)).toBeNull();
});

test('reports nothing when the session never received audio', () => {
  // No binary frame ever arrived, so there is no clock to measure against — a session worth seeing
  // in telemetry as a null, not as a zero.
  expect(speechFinalLagMsOf(5_000, null, 2)).toBeNull();
});
