import { expect, test } from 'bun:test';
import { buildCueUserPrompt, _parseCuesForTest as parseCues } from '../src/services/cue-engine.service.js';
import type { CueContext, TranscriptSegment } from '../src/types/index.js';

const ctx: CueContext = {
  company: 'Acme',
  overview: 'Series B logistics SaaS',
  outreachAngle: 'scaling ops team',
  signals: [{ summary: 'Hiring 20 SDRs', relevance: 'ramp pressure' }],
};
const transcript: TranscriptSegment[] = [
  { speaker: 'rep', text: 'Hi, thanks for taking the call.', at: '' },
  { speaker: 'prospect', text: 'We already use a competitor and it works fine.', at: '' },
];

test('buildCueUserPrompt includes research context and labels speakers', () => {
  const p = buildCueUserPrompt(ctx, transcript);
  expect(p).toContain('Acme');
  expect(p).toContain('Hiring 20 SDRs');
  expect(p).toContain('SELLER: Hi');
  expect(p).toContain('BUYER: We already use a competitor');
});

test('buildCueUserPrompt handles no research and empty transcript', () => {
  const p = buildCueUserPrompt({}, []);
  expect(p).toContain('(no research on file)');
  expect(p).toContain('(call just started)');
});

test('buildCueUserPrompt keeps only the most recent turns', () => {
  const many: TranscriptSegment[] = Array.from({ length: 12 }, (_, i) => ({ speaker: 'rep', text: `turn ${i}`, at: '' }));
  const p = buildCueUserPrompt({}, many);
  expect(p).toContain('turn 11');
  expect(p).not.toContain('turn 0\n'); // earliest turns trimmed
});

test('parseCues accepts valid cues, caps at 3, coerces unknown kinds, strips fences', () => {
  const out = parseCues('```json\n' + JSON.stringify({
    cues: [
      { kind: 'objection', text: 'Incumbent in place' },
      { kind: 'answer', text: 'Ask what is missing today' },
      { kind: 'weird', text: 'coerced to answer' },
      { kind: 'proof', text: 'fourth is dropped' },
    ],
  }) + '\n```');
  expect(out).toHaveLength(3);
  expect(out[0]).toEqual({ kind: 'objection', text: 'Incumbent in place' });
  expect(out[2].kind).toBe('answer'); // unknown kind coerced
});

test('parseCues returns [] on garbage or missing array', () => {
  expect(parseCues('not json')).toEqual([]);
  expect(parseCues('{}')).toEqual([]);
  expect(parseCues(JSON.stringify({ cues: 'nope' }))).toEqual([]);
});

test('parseCues drops entries without text', () => {
  expect(parseCues(JSON.stringify({ cues: [{ kind: 'answer' }, { kind: 'answer', text: '   ' }] }))).toEqual([]);
});
