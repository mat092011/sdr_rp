import { describe, expect, it } from 'bun:test';
import {
  summarizeQuality,
  compareQuality,
  type QualityEventRow,
} from '../src/services/quality-metrics.service.js';

function row(metadata: Record<string, unknown>, createdAt = '2026-07-29T12:00:00Z'): QualityEventRow {
  return { feature: 'sequences', created_at: createdAt, metadata };
}

describe('summarizeQuality', () => {
  it('handles an empty window', () => {
    const s = summarizeQuality([]);
    expect(s.total).toBe(0);
    expect(s.byAdmissionStatus).toEqual({});
    expect(s.gateSeen).toBe(false);
  });

  it('counts totals and segments', () => {
    const s = summarizeQuality([
      row({ admissionStatus: 'send', evidenceLevel: 'high', ownerFit: 'owner' }),
      row({ admissionStatus: 'send', evidenceLevel: 'medium', ownerFit: 'adjacent' }),
      row({ admissionStatus: 'wrong_owner', evidenceLevel: 'low', ownerFit: 'mismatch' }),
    ]);
    expect(s.total).toBe(3);
    expect(s.byAdmissionStatus).toEqual({ send: 2, wrong_owner: 1 });
    expect(s.byEvidenceLevel).toEqual({ high: 1, medium: 1, low: 1 });
    expect(s.byOwnerFit).toEqual({ owner: 1, adjacent: 1, mismatch: 1 });
  });

  it('counts suppressed, retried and resolved separately', () => {
    const s = summarizeQuality([
      row({ suppressed: true }),
      row({ retried: true, signalResolved: true }),
      row({ signalResolved: true }),
    ]);
    expect(s.suppressed).toBe(1);
    expect(s.retried).toBe(1);
    expect(s.signalResolved).toBe(2);
  });

  // Absent validity is not a failure: a suppressed request never generated.
  it('counts only explicit validation failures', () => {
    const s = summarizeQuality([row({ valid: false }), row({ valid: true }), row({})]);
    expect(s.failedValidation).toBe(1);
  });

  it('tallies violation codes across rows', () => {
    const s = summarizeQuality([
      row({ hardViolations: ['stock_any_thoughts', 'missing_recipient_name'] }),
      row({ hardViolations: ['stock_any_thoughts'], softViolations: ['body_too_long'] }),
    ]);
    expect(s.hardViolations).toEqual({ stock_any_thoughts: 2, missing_recipient_name: 1 });
    expect(s.softViolations).toEqual({ body_too_long: 1 });
  });

  it('reports capability and proof fit', () => {
    const s = summarizeQuality([
      row({ capabilityFit: 'exact', proofFit: 'exact' }),
      row({ capabilityFit: 'none', proofFit: 'mismatched' }),
    ]);
    expect(s.byCapabilityFit).toEqual({ exact: 1, none: 1 });
    expect(s.byProofFit).toEqual({ exact: 1, mismatched: 1 });
  });

  it('notes whether the gate was enabled anywhere in the window', () => {
    expect(summarizeQuality([row({})]).gateSeen).toBe(false);
    expect(summarizeQuality([row({ gateEnabled: true })]).gateSeen).toBe(true);
  });

  it('ignores malformed metadata rather than throwing', () => {
    const s = summarizeQuality([
      { feature: 'generate', metadata: null },
      { feature: 'generate' },
      row({ admissionStatus: 42, hardViolations: 'not-an-array' }),
    ]);
    expect(s.total).toBe(3);
    expect(s.byAdmissionStatus).toEqual({});
    expect(s.hardViolations).toEqual({});
  });

  it('separates features', () => {
    const s = summarizeQuality([
      { feature: 'generate', metadata: {} },
      { feature: 'sequences', metadata: {} },
      { feature: 'sequences', metadata: {} },
    ]);
    expect(s.byFeature).toEqual({ generate: 1, sequences: 2 });
  });
});

describe('compareQuality', () => {
  it('splits the window chronologically regardless of input order', () => {
    // Supplied newest-first, as the query returns them.
    const trend = compareQuality([
      row({ hardViolations: ['stock_any_thoughts'] }, '2026-07-29T00:00:00Z'),
      row({ hardViolations: ['stock_any_thoughts'] }, '2026-07-28T00:00:00Z'),
      row({}, '2026-07-27T00:00:00Z'),
      row({}, '2026-07-26T00:00:00Z'),
    ]);
    expect(trend.earlier.total).toBe(2);
    expect(trend.later.total).toBe(2);
    // The two violations are the most recent rows, so they land in `later`.
    expect(trend.later.hardViolations.stock_any_thoughts).toBe(2);
    expect(trend.earlier.hardViolations.stock_any_thoughts).toBeUndefined();
  });

  it('reports a positive delta when violations increase', () => {
    const trend = compareQuality([
      row({ hardViolations: ['missing_recipient_name'] }, '2026-07-29T00:00:00Z'),
      row({}, '2026-07-20T00:00:00Z'),
    ]);
    expect(trend.hardViolationDelta.missing_recipient_name).toBe(1);
  });

  it('reports a negative delta when violations decrease', () => {
    const trend = compareQuality([
      row({}, '2026-07-29T00:00:00Z'),
      row({ hardViolations: ['missing_recipient_name'] }, '2026-07-20T00:00:00Z'),
    ]);
    expect(trend.hardViolationDelta.missing_recipient_name).toBe(-1);
  });

  // An unchanged code is noise when the question is what moved.
  it('omits codes that did not change', () => {
    const trend = compareQuality([
      row({ hardViolations: ['stock_thumbs'] }, '2026-07-29T00:00:00Z'),
      row({ hardViolations: ['stock_thumbs'] }, '2026-07-20T00:00:00Z'),
    ]);
    expect(trend.hardViolationDelta).toEqual({});
  });

  it('handles an empty window', () => {
    const trend = compareQuality([]);
    expect(trend.earlier.total).toBe(0);
    expect(trend.later.total).toBe(0);
  });
});
