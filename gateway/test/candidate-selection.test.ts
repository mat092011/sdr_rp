import { describe, expect, it } from 'bun:test';
import {
  variantCountFor,
  selectVariants,
  VARIANT_DUPLICATE_THRESHOLD,
  type Variant,
} from '../src/services/candidate-selection.service.js';

function v(index: number, body: string): Variant {
  return { index, body, subject: `subject ${index}` };
}

describe('variantCountFor', () => {
  it('returns one when the feature is off', () => {
    for (const level of ['high', 'medium', 'low', 'none'] as const) {
      expect(variantCountFor(level, false)).toBe(1);
    }
  });

  // The middle band is where a choice earns its tokens.
  it('offers a choice only at medium evidence', () => {
    expect(variantCountFor('medium', true)).toBe(2);
  });

  // High-evidence first attempts passed 9/10 historically; a second option costs
  // output tokens and the seller's attention for no gain.
  it('returns one at high evidence', () => {
    expect(variantCountFor('high', true)).toBe(1);
  });

  // A weak case does not get stronger by being written twice.
  it('returns one at low and none', () => {
    expect(variantCountFor('low', true)).toBe(1);
    expect(variantCountFor('none', true)).toBe(1);
  });
});

describe('selectVariants', () => {
  it('keeps genuinely different variants', () => {
    const result = selectVariants([
      v(1, 'Jordan — two new regions means more ramping at once. Worth a look? Alex'),
      v(2, 'Jordan — managers absorb that coaching load personally this quarter. Relevant? Alex'),
    ]);
    expect(result.kept).toHaveLength(2);
    expect(result.droppedAsDuplicate).toEqual([]);
  });

  it('drops a near-duplicate', () => {
    const body = 'Jordan — two new regions means more ramping at once right now. Worth a look? Alex';
    const result = selectVariants([v(1, body), v(2, body)]);
    expect(result.kept).toHaveLength(1);
    expect(result.droppedAsDuplicate).toEqual([2]);
  });

  // Compared against everything kept, not just the previous one, so three
  // near-identical variants collapse to one rather than two.
  it('collapses three near-identical variants to one', () => {
    const body = 'Jordan — two new regions means more ramping at once right now. Worth a look? Alex';
    const result = selectVariants([v(1, body), v(2, `${body} `), v(3, body)]);
    expect(result.kept).toHaveLength(1);
    expect(result.droppedAsDuplicate).toEqual([2, 3]);
  });

  // Dropping everything would leave the seller with nothing; a duplicate is a
  // weak signal, not a validity failure.
  it('always keeps the first variant', () => {
    const body = 'Jordan — identical text here for both. Alex';
    const result = selectVariants([v(1, body), v(2, body)]);
    expect(result.kept[0]?.index).toBe(1);
  });

  it('skips empty bodies', () => {
    const result = selectVariants([v(1, '   '), v(2, 'Jordan — a real email with content. Alex')]);
    expect(result.kept).toHaveLength(1);
    expect(result.kept[0]?.index).toBe(2);
  });

  it('handles an empty input', () => {
    const result = selectVariants([]);
    expect(result.kept).toEqual([]);
    expect(result.droppedAsDuplicate).toEqual([]);
  });

  it('handles a single variant', () => {
    expect(selectVariants([v(1, 'Jordan — one option only. Alex')]).kept).toHaveLength(1);
  });

  it('respects a custom threshold', () => {
    const a = v(1, 'Jordan — two new regions means more ramping at once. Worth a look? Alex');
    const b = v(2, 'Jordan — two new regions means more ramping at once. Relevant? Alex');
    // Near-identical: strict threshold keeps both, loose threshold collapses them.
    expect(selectVariants([a, b], 0.99).kept).toHaveLength(2);
    expect(selectVariants([a, b], 0.1).kept).toHaveLength(1);
  });

  it('exposes a sane default threshold', () => {
    expect(VARIANT_DUPLICATE_THRESHOLD).toBeGreaterThan(0);
    expect(VARIANT_DUPLICATE_THRESHOLD).toBeLessThan(1);
  });
});
