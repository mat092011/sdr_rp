import { expect, test } from 'bun:test';
import { speechFinalLagMsOf } from '../src/routes/ai/transcribe-stream.js';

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
