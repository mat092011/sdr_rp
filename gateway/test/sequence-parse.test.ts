import { describe, expect, it } from 'bun:test';
import { parseSequence } from '../src/routes/ai/sequences.js';

// A valid 5-email sequence, used as the base for mutation in the failure cases.
function validSequence() {
  return {
    sequence: [
      { email: 1, sendDay: 1, type: 'Problem Email', subject: 'q3 hiring push', body: 'Body one.' },
      { email: 2, sendDay: 3, type: 'Bubble Up', subject: 'Re: q3 hiring push', body: 'Body two.' },
      { email: 3, sendDay: 7, type: 'Make It Real', subject: 'Re: q3 hiring push', body: 'Body three.' },
      { email: 4, sendDay: 11, type: 'Second Problem', subject: 'ramp coverage', body: 'Body four.' },
      { email: 5, sendDay: 19, type: 'Breakup', subject: 'timing', body: 'Body five.' },
    ],
  };
}

describe('parseSequence', () => {
  it('accepts a well-formed sequence', () => {
    const parsed = parseSequence(JSON.stringify(validSequence()));
    expect(parsed).not.toBeNull();
    expect(parsed!.sequence).toHaveLength(5);
    expect(parsed!.sequence[0].subject).toBe('q3 hiring push');
  });

  it('strips a markdown fence the model added despite instructions', () => {
    const fenced = '```json\n' + JSON.stringify(validSequence()) + '\n```';
    expect(parseSequence(fenced)).not.toBeNull();
  });

  // The previous implementation returned HTTP 200 with empty content on a
  // measurable share of calls; empty must be a parse failure, not a pass.
  it.each([
    ['empty string', ''],
    ['whitespace only', '   \n  '],
    ['not JSON', 'Here is your sequence!'],
    ['truncated JSON', '{"sequence": [{"email": 1,'],
  ])('rejects %s', (_label, raw) => {
    expect(parseSequence(raw)).toBeNull();
  });

  it('rejects a sequence with the wrong email count', () => {
    const short = validSequence();
    short.sequence = short.sequence.slice(0, 3);
    expect(parseSequence(JSON.stringify(short))).toBeNull();
  });

  // Length is evidence-derived now, so the expected count is a parameter rather
  // than a fixed five.
  it('accepts a shorter sequence when that many were requested', () => {
    const short = validSequence();
    short.sequence = short.sequence.slice(0, 2);
    expect(parseSequence(JSON.stringify(short), 2)).not.toBeNull();
  });

  it('rejects five emails when fewer were requested', () => {
    expect(parseSequence(JSON.stringify(validSequence()), 2)).toBeNull();
  });

  // The old length-only check passed these through: five entries was enough,
  // regardless of whether any of them were usable as an email.
  it('rejects an email with an empty body', () => {
    const bad = validSequence();
    bad.sequence[2].body = '';
    expect(parseSequence(JSON.stringify(bad))).toBeNull();
  });

  it('rejects an email with a missing subject', () => {
    const bad = validSequence() as unknown as { sequence: Record<string, unknown>[] };
    delete bad.sequence[1].subject;
    expect(parseSequence(JSON.stringify(bad))).toBeNull();
  });

  it('rejects an unknown email type label', () => {
    const bad = validSequence();
    bad.sequence[4].type = 'Close';
    expect(parseSequence(JSON.stringify(bad))).toBeNull();
  });

  it('rejects a bare array without the sequence envelope', () => {
    expect(parseSequence(JSON.stringify(validSequence().sequence))).toBeNull();
  });
});
