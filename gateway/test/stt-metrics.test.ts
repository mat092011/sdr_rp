import { expect, test } from 'bun:test';
import {
  FalseCutTally,
  firstWordAudioMsOf,
  InterimCadence,
  mergeKeyterms,
  PendingAudioRelay,
  sanitizeKeyterms,
  speechFinalLagMsOf,
  sttStreamingAllowed,
} from '../src/routes/ai/transcribe-stream.js';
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

// C6c shadow data. The false-cut rate that gates C6b cannot be produced by talking today — the
// 1200 ms client detector still ends every turn, so provider endpointing decides nothing. What it
// *would* have decided is observable: speech continuing past a `speech_final` is a turn that would
// have been cut mid-sentence.

test('a turn the rep finished cleanly counts one speech_final and no speech after it', () => {
  const tally = new FalseCutTally();
  tally.record({ speechFinal: false, audioEndSec: 4.2 });
  tally.record({ speechFinal: true, audioEndSec: 9.1 });

  expect(tally.count).toBe(1);
  expect(tally.afterFinalMs).toBe(0);
});

test('speech continuing past a speech_final is what a false cut looks like', () => {
  const tally = new FalseCutTally();
  // The rep paused to think at 5.0 s; endpointing called it a turn, then they carried on for 3.4 s.
  tally.record({ speechFinal: true, audioEndSec: 5.0 });
  tally.record({ speechFinal: false, audioEndSec: 6.8 });
  tally.record({ speechFinal: true, audioEndSec: 8.4 });

  expect(tally.count).toBe(2);
  expect(tally.afterFinalMs).toBe(3400);
});

test('measures on the audio timeline, so the first speech_final is the reference', () => {
  const tally = new FalseCutTally();
  tally.record({ speechFinal: true, audioEndSec: 2.0 });
  tally.record({ speechFinal: true, audioEndSec: 4.0 });
  tally.record({ speechFinal: true, audioEndSec: 7.5 });

  // Three would-be cuts, measured from the first — not the gap between the last two.
  expect(tally.count).toBe(3);
  expect(tally.afterFinalMs).toBe(5500);
});

test('counts the cut but reports no distance when the provider sent no timeline', () => {
  const tally = new FalseCutTally();
  tally.record({ speechFinal: true });

  expect(tally.count).toBe(1);
  expect(tally.afterFinalMs).toBeNull();
});

test('a turn with no speech_final at all reports no false-cut figure', () => {
  const tally = new FalseCutTally();
  tally.record({ speechFinal: false, audioEndSec: 3.0 });

  expect(tally.count).toBe(0);
  expect(tally.afterFinalMs).toBeNull();
});

// C6c — keyterms come off the wire, so they are bounded before they reach Deepgram. The provider
// errors past 500 tokens per request, which would take a whole turn down over a transcription hint.

test('keeps plain terms, trimmed and de-duplicated', () => {
  expect(sanitizeKeyterms([' Neurobound ', 'Neurobound', 'VP of Sales', ''])).toEqual([
    'Neurobound',
    'VP of Sales',
  ]);
});

test('ignores anything that is not a list of strings', () => {
  expect(sanitizeKeyterms(undefined)).toEqual([]);
  expect(sanitizeKeyterms('Neurobound')).toEqual([]);
  expect(sanitizeKeyterms([42, null, { term: 'x' }])).toEqual([]);
});

test('bounds both the number of terms and their length', () => {
  const many = Array.from({ length: 80 }, (_, i) => `term${i}`);
  expect(sanitizeKeyterms(many)).toHaveLength(50);
  expect(sanitizeKeyterms(['x'.repeat(300)])[0]).toHaveLength(80);
});

// The uplink is a service-wide capability. It shipped opt-in while C6a was unproven and that reached
// one prod tenant out of four; the flag is SQL-only, so an opt-in default silently strands every new
// tenant on the batch path. These pin the inversion — the kind of change a refactor reverts by eye.

test('streams for a tenant that has never heard of the flag', () => {
  expect(sttStreamingAllowed(true, undefined)).toBe(true);
  expect(sttStreamingAllowed(true, {})).toBe(true);
  expect(sttStreamingAllowed(true, { trainPrompts: true })).toBe(true);
});

test('honours an explicit per-tenant opt-out', () => {
  expect(sttStreamingAllowed(true, { streamingStt: false })).toBe(false);
  expect(sttStreamingAllowed(true, { streamingStt: true })).toBe(true);
});

test('the server switch overrides any tenant flag', () => {
  expect(sttStreamingAllowed(false, { streamingStt: true })).toBe(false);
  expect(sttStreamingAllowed(false, undefined)).toBe(false);
});

// `firstWordAudioMs` — the lead-in the capture actually had. The first-word defect survived one
// confident misdiagnosis (the 2026-08-10 persistent-mic change fixed a real but smaller term), so the
// next round is decided by a number rather than by reasoning about it.

test('reports how much audio preceded the first word', () => {
  expect(firstWordAudioMsOf(null, { text: 'thanks for taking', audioStartSec: 0.42 })).toBe(420);
  // Recording began after the rep was already talking: there was no lead-in at all.
  expect(firstWordAudioMsOf(null, { text: 'mean, firstly', audioStartSec: 0 })).toBe(0);
});

test('ignores a bare speech_final, which marks silence rather than words', () => {
  // Using its position would report a lead-in the rep never had — the segment carries no speech.
  expect(firstWordAudioMsOf(null, { text: '', audioStartSec: 3.5 })).toBeNull();
  expect(firstWordAudioMsOf(null, { text: 'hello', audioStartSec: undefined })).toBeNull();
});

test('keeps the first answer, since only the first segment locates the first word', () => {
  expect(firstWordAudioMsOf(120, { text: 'and another thing', audioStartSec: 9.9 })).toBe(120);
  // Zero is an answer, not a missing one — it is the reading that means the onset was clipped.
  expect(firstWordAudioMsOf(0, { text: 'and another thing', audioStartSec: 9.9 })).toBe(0);
});

// `InterimCadence` — the live transcript's arrival, which the rep called late and jerky. It has two
// causes needing opposite fixes and they are indistinguishable by eye, so they get counted.

test('counts interim frames and the longest stall between them', () => {
  const cadence = new InterimCadence();
  cadence.record(1_000);
  cadence.record(1_120);
  cadence.record(2_400);
  cadence.record(2_500);

  expect(cadence.count).toBe(4);
  // 2400 - 1120, not the span of the turn: a single long stall is what reads as a chunk boundary.
  expect(cadence.maxGapMs).toBe(1280);
  expect(cadence.firstMs(900)).toBe(100);
});

test('reports null, never zero, for a turn that produced no interims', () => {
  const cadence = new InterimCadence();

  // A count of 0 is a fact. A `firstMs` of 0 would claim the text appeared instantly, which is the
  // exact opposite of what a turn with no interims did.
  expect(cadence.count).toBe(0);
  expect(cadence.firstMs(900)).toBeNull();
  expect(cadence.maxGapMs).toBeNull();
});

test('a single interim has no gap to report', () => {
  const cadence = new InterimCadence();
  cadence.record(1_000);

  expect(cadence.maxGapMs).toBeNull();
  expect(cadence.firstMs(1_000)).toBe(0);
});

// The static sales vocabulary. Reps code-switch into English jargon mid-Russian, and with
// AI_DEEPGRAM_MULTILINGUAL off a single-language model has no reason to expect it — prod returned
// "Amazon" correctly and mangled "Cold outreach" in the same call.

test('appends the static vocabulary behind the call-specific terms', () => {
  const merged = mergeKeyterms(['Daniel Kunde', 'Neurobound']);

  expect(merged.slice(0, 2)).toEqual(['Daniel Kunde', 'Neurobound']);
  expect(merged).toContain('cold outreach');
});

test('never lets static vocabulary displace the call-specific terms', () => {
  // The cap is 50 and the static list is long enough to fill it. A call carrying that many of its own
  // names must keep every one of them: a persona name is what this call is about, "pipeline" is not.
  const callTerms = Array.from({ length: 50 }, (_, i) => `Persona ${i}`);
  const merged = mergeKeyterms(callTerms);

  expect(merged).toEqual(callTerms);
  expect(merged).not.toContain('cold outreach');
});

test('drops a static term the call already supplied, rather than sending it twice', () => {
  const merged = mergeKeyterms(['Pipeline']);

  // Keyterm Prompting weighs each occurrence separately, so a duplicate silently doubles the bias.
  expect(merged.filter((term) => term.toLowerCase() === 'pipeline')).toEqual(['Pipeline']);
});
