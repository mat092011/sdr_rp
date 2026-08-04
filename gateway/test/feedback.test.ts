import { describe, expect, it } from 'bun:test';
import {
  levenshtein,
  editRatio,
  summarizeFeedback,
  type FeedbackRow,
} from '../src/services/feedback.service.js';

describe('levenshtein', () => {
  it.each([
    ['identical', 'hello', 'hello', 0],
    ['one substitution', 'hello', 'hallo', 1],
    ['one insertion', 'hello', 'helloo', 1],
    ['one deletion', 'hello', 'hell', 1],
    ['empty vs text', '', 'abc', 3],
    ['text vs empty', 'abc', '', 3],
    ['both empty', '', '', 0],
  ])('%s', (_label, a, b, expected) => {
    expect(levenshtein(a, b)).toBe(expected);
  });

  it('is symmetric', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(levenshtein('sitting', 'kitten'));
  });
});

describe('editRatio', () => {
  it('is 0 for untouched text', () => {
    expect(editRatio('Jordan — worth a look?', 'Jordan — worth a look?')).toBe(0);
  });

  it('is 1 for a complete rewrite', () => {
    expect(editRatio('aaaa', 'bbbb')).toBe(1);
  });

  it('is small for a light edit', () => {
    const ratio = editRatio('Jordan — worth a look?', 'Jordan — worth a look at?');
    expect(ratio).toBeGreaterThan(0);
    expect(ratio).toBeLessThan(0.2);
  });

  // Normalising by the longer string keeps additions and deletions comparable.
  it('treats halving and doubling as similarly substantial', () => {
    const halved = editRatio('aaaaaaaa', 'aaaa');
    const doubled = editRatio('aaaa', 'aaaaaaaa');
    expect(halved).toBeCloseTo(doubled, 5);
  });

  it('stays within 0..1', () => {
    for (const [a, b] of [
      ['', ''],
      ['a', ''],
      ['', 'a'],
      ['short', 'a much longer replacement string entirely'],
    ]) {
      const ratio = editRatio(a as string, b as string);
      expect(ratio).toBeGreaterThanOrEqual(0);
      expect(ratio).toBeLessThanOrEqual(1);
    }
  });

  // Unbounded O(n·m) on request-path user input is a way to stall the loop.
  it('handles very long input without blowing up', () => {
    const ratio = editRatio('x'.repeat(50000), 'y'.repeat(50000));
    expect(ratio).toBeGreaterThan(0);
    expect(ratio).toBeLessThanOrEqual(1);
  });
});

describe('summarizeFeedback', () => {
  function row(over: Partial<FeedbackRow> = {}): FeedbackRow {
    return { action: 'accepted', evidence_level: 'high', admission_status: 'send', ...over };
  }

  it('handles no feedback', () => {
    const s = summarizeFeedback([]);
    expect(s.total).toBe(0);
    expect(s.meanEditRatio).toBeNull();
    expect(s.byAction).toEqual({});
  });

  it('counts actions', () => {
    const s = summarizeFeedback([row(), row(), row({ action: 'discarded' })]);
    expect(s.total).toBe(3);
    expect(s.byAction).toEqual({ accepted: 2, discarded: 1 });
    expect(s.acceptedUnchanged).toBe(2);
  });

  it('averages edit ratio over edited rows only', () => {
    const s = summarizeFeedback([
      row({ action: 'edited', edit_ratio: 0.2 }),
      row({ action: 'edited', edit_ratio: 0.4 }),
      row({ action: 'accepted' }),
    ]);
    expect(s.meanEditRatio).toBeCloseTo(0.3, 5);
  });

  it('accepts a numeric string edit ratio from the driver', () => {
    const s = summarizeFeedback([row({ action: 'edited', edit_ratio: '0.5' })]);
    expect(s.meanEditRatio).toBeCloseTo(0.5, 5);
  });

  it('segments actions by evidence level', () => {
    const s = summarizeFeedback([
      row({ evidence_level: 'high', action: 'accepted' }),
      row({ evidence_level: 'low', action: 'discarded' }),
      row({ evidence_level: 'low', action: 'discarded' }),
    ]);
    expect(s.byEvidenceLevel.high).toEqual({ accepted: 1 });
    expect(s.byEvidenceLevel.low).toEqual({ discarded: 2 });
  });

  it('buckets a missing evidence level as unknown', () => {
    const s = summarizeFeedback([row({ evidence_level: null })]);
    expect(s.byEvidenceLevel.unknown).toEqual({ accepted: 1 });
  });

  // The number that says whether the admission policy is over-suppressing: copy
  // it would have blocked, that the seller kept anyway.
  it('counts output kept despite a blocking admission status', () => {
    const s = summarizeFeedback([
      row({ admission_status: 'wrong_owner', action: 'accepted' }),
      row({ admission_status: 'capability_mismatch', action: 'sent' }),
      row({ admission_status: 'wrong_owner', action: 'discarded' }),
      row({ admission_status: 'send', action: 'accepted' }),
    ]);
    expect(s.keptDespiteBlockingStatus).toBe(2);
  });

  // 'liked' replaced 'accepted' in the UI, so it has to count as kept — the
  // whole point of this number is whether sellers keep what the policy would
  // have blocked, and it would read as zero for every new row otherwise.
  it('counts a like as kept, and a dislike as not', () => {
    const s = summarizeFeedback([
      row({ admission_status: 'needs_research', action: 'liked' }),
      row({ admission_status: 'needs_research', action: 'disliked' }),
    ]);
    expect(s.keptDespiteBlockingStatus).toBe(1);
    expect(s.byAction).toEqual({ liked: 1, disliked: 1 });
  });

  // The retired pair still has to be countable: the rows exist and the series
  // is meant to be read across months.
  it('leaves acceptedUnchanged measuring "accepted" only', () => {
    const s = summarizeFeedback([row({ action: 'liked' }), row({ action: 'accepted' })]);
    expect(s.acceptedUnchanged).toBe(1);
  });

  it('skips rows with no action rather than throwing', () => {
    const s = summarizeFeedback([{ action: null }, {}, row()]);
    expect(s.total).toBe(1);
  });
});
