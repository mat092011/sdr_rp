import { describe, expect, it } from 'bun:test';
import {
  evaluateAdmission,
  matchOwner,
  isStale,
  functionsOf,
  seniorityOf,
  allowedSequenceLength,
  STALE_AFTER_DAYS,
  type AdmissionInput,
  type AdmissionSignal,
} from '../src/services/admission.service.js';

const NOW = new Date('2026-07-29T12:00:00Z');

function daysAgo(n: number): string {
  return new Date(NOW.getTime() - n * 86_400_000).toISOString().slice(0, 10);
}

/** A fully-populated, healthy signal. Mutated per-case for the failure paths. */
function goodSignal(over: Partial<AdmissionSignal> = {}): AdmissionSignal {
  return {
    summary: 'Hiring 20 AEs across two regions',
    eventDate: daysAgo(10),
    verified: true,
    directness: 'direct',
    strength: 'strong',
    candidateOwners: ['VP Sales', 'Head of Enablement'],
    candidateWorkflows: ['new-rep ramp'],
    ...over,
  };
}

function input(over: Partial<AdmissionInput> = {}): AdmissionInput {
  return {
    recipientTitle: 'VP Sales',
    signal: goodSignal(),
    hasManualSignal: false,
    hasProof: false,
    now: NOW,
    ...over,
  };
}

describe('functionsOf / seniorityOf', () => {
  it('extracts function from a title', () => {
    expect(functionsOf('VP Sales')).toContain('sales');
    expect(functionsOf('Head of Revenue Enablement')).toContain('enablement');
    expect(functionsOf('Director of RevOps')).toContain('revops');
    expect(functionsOf('CFO')).toContain('finance');
  });

  it('returns nothing for an unclassifiable title', () => {
    expect(functionsOf('Chief Vibes Officer')).toEqual([]);
  });

  it('ranks seniority', () => {
    expect(seniorityOf('CRO')).toBe(5);
    expect(seniorityOf('VP Sales')).toBe(4);
    expect(seniorityOf('Director of Sales')).toBe(3);
    expect(seniorityOf('Sales Manager')).toBe(2);
    expect(seniorityOf('Account Executive')).toBe(1);
  });
});

describe('matchOwner', () => {
  it('treats a close same-function role as the owner', () => {
    expect(matchOwner('VP Sales', ['Head of Sales'])).toBe('owner');
    expect(matchOwner('Sales Manager', ['Director of Sales'])).toBe('owner');
  });

  it('treats a distant same-function role as adjacent', () => {
    expect(matchOwner('Account Executive', ['CRO'])).toBe('adjacent');
  });

  it('flags an unrelated function as a mismatch', () => {
    expect(matchOwner('CFO', ['VP Sales', 'Head of Enablement'])).toBe('mismatch');
  });

  // Seniority must not confer cross-functional ownership, or wrong_owner becomes
  // unreachable for the most senior recipients. A CFO is not a fit for a
  // sales-ramp signal just because they are C-level.
  it('does not let seniority override a function mismatch', () => {
    expect(matchOwner('CFO', ['VP Sales'])).toBe('mismatch');
    expect(matchOwner('CTO', ['Head of Enablement'])).toBe('mismatch');
  });

  // A CEO maps to no single function, so fit is indeterminate rather than bad —
  // and indeterminate must not block.
  it('returns unknown for a title with no identifiable function', () => {
    expect(matchOwner('CEO', ['Head of Enablement'])).toBe('unknown');
  });

  // The single most important behaviour: absent data must not read as a bad fit,
  // or every pre-Phase-2 signal would be blocked as wrong_owner.
  it.each([
    ['no candidate owners', 'VP Sales', [] as string[]],
    ['no recipient title', '', ['VP Sales']],
    ['unclassifiable recipient', 'Chief Vibes Officer', ['VP Sales']],
    ['unclassifiable owners', 'VP Sales', ['Stakeholder']],
  ])('returns unknown for %s', (_label, title, owners) => {
    expect(matchOwner(title, owners)).toBe('unknown');
  });
});

describe('isStale', () => {
  it('accepts a recent event', () => {
    expect(isStale(daysAgo(10), NOW)).toBe(false);
  });

  it('rejects an event past the window', () => {
    expect(isStale(daysAgo(STALE_AFTER_DAYS + 1), NOW)).toBe(true);
  });

  it('accepts an event exactly at the boundary', () => {
    expect(isStale(daysAgo(STALE_AFTER_DAYS), NOW)).toBe(false);
  });

  it.each([
    ['a missing date', undefined],
    ['an unparseable date', 'sometime last spring'],
  ])('does not treat %s as stale', (_label, date) => {
    expect(isStale(date, NOW)).toBe(false);
  });
});

describe('evaluateAdmission', () => {
  it('admits a direct, verified, role-owned signal', () => {
    const d = evaluateAdmission(input());
    expect(d.status).toBe('send');
    expect(d.blocking).toBe(false);
    expect(d.ownerFit).toBe('owner');
    expect(d.evidenceLevel).toBe('medium');
  });

  it('rates a direct owner-fit signal with proof as high evidence', () => {
    const d = evaluateAdmission(input({ hasProof: true }));
    expect(d.evidenceLevel).toBe('high');
    expect(d.remediation).toEqual([]);
  });

  it('suggests adding proof when none is present', () => {
    expect(evaluateAdmission(input()).remediation).toContain('add_proof');
  });

  it('blocks when the recipient does not own the implied problem', () => {
    const d = evaluateAdmission(input({ recipientTitle: 'CFO' }));
    expect(d.status).toBe('wrong_owner');
    expect(d.blocking).toBe(true);
    expect(d.remediation).toContain('choose_recipient');
  });

  it('blocks a stale event and offers a refresh', () => {
    const d = evaluateAdmission(input({ signal: goodSignal({ eventDate: daysAgo(400) }) }));
    expect(d.status).toBe('needs_research');
    expect(d.reasonCode).toBe('signal_stale');
    expect(d.remediation).toContain('refresh_research');
  });

  it('blocks an explicitly unverified signal', () => {
    const d = evaluateAdmission(input({ signal: goodSignal({ verified: false }) }));
    expect(d.status).toBe('needs_research');
    expect(d.reasonCode).toBe('signal_unverified');
  });

  it('downgrades company-wide news to timing only', () => {
    const d = evaluateAdmission(input({ signal: goodSignal({ directness: 'generic' }) }));
    expect(d.status).toBe('send_timing_only');
    expect(d.blocking).toBe(false);
  });

  it('treats hand-typed signal text as timing only', () => {
    const d = evaluateAdmission(input({ signal: null, hasManualSignal: true }));
    expect(d.status).toBe('send_timing_only');
    expect(d.reasonCode).toBe('manual_signal_unverified');
    expect(d.blocking).toBe(false);
  });

  it('allows a role-level email when there is no signal but a known title', () => {
    const d = evaluateAdmission(input({ signal: null }));
    expect(d.status).toBe('role_level_only');
    expect(d.blocking).toBe(false);
  });

  it('blocks with neither signal nor title', () => {
    const d = evaluateAdmission(input({ signal: null, recipientTitle: '' }));
    expect(d.status).toBe('insufficient_evidence');
    expect(d.blocking).toBe(true);
    expect(d.missingContext).toContain('recipient_title');
    expect(d.remediation).toContain('add_recipient_title');
  });

  // A signal from a run created before the typed fields existed carries only a
  // summary. It must still be admitted rather than blocked on absent metadata.
  it('admits a pre-Phase-2 signal that has only a summary', () => {
    const d = evaluateAdmission(input({ signal: { summary: 'Legacy signal' } }));
    expect(d.status).toBe('send');
    expect(d.blocking).toBe(false);
    expect(d.ownerFit).toBe('unknown');
  });

  it('does not block when verified is absent rather than false', () => {
    const d = evaluateAdmission(input({ signal: goodSignal({ verified: undefined }) }));
    expect(d.status).toBe('send');
  });
});

describe('evaluateAdmission — capability fit', () => {
  it('blocks when no reviewed capability covers the work', () => {
    const d = evaluateAdmission(input({ capabilityFit: 'none' }));
    expect(d.status).toBe('capability_mismatch');
    expect(d.blocking).toBe(true);
    expect(d.missingContext).toContain('supported_capability');
    expect(d.remediation).toContain('add_capability');
  });

  // Checked ahead of owner fit: if nothing in the product serves this work,
  // telling the seller to pick another recipient sends them down a dead end.
  it('reports capability mismatch ahead of a wrong recipient', () => {
    const d = evaluateAdmission(input({ recipientTitle: 'CFO', capabilityFit: 'none' }));
    expect(d.status).toBe('capability_mismatch');
  });

  it('admits an exact capability match', () => {
    expect(evaluateAdmission(input({ capabilityFit: 'exact' })).status).toBe('send');
  });

  it('admits an adjacent capability match', () => {
    expect(evaluateAdmission(input({ capabilityFit: 'adjacent' })).status).toBe('send');
  });

  // An unpopulated registry passes undefined, which must behave exactly as it
  // did before the registry existed.
  it('does not block when capability fit was not evaluated', () => {
    const d = evaluateAdmission(input({ capabilityFit: undefined }));
    expect(d.status).toBe('send');
    expect(d.missingContext).not.toContain('supported_capability');
  });
});

describe('allowedSequenceLength', () => {
  it('allows five touches only at high evidence', () => {
    expect(allowedSequenceLength(evaluateAdmission(input({ hasProof: true })))).toBe(5);
  });

  it('shortens the sequence as evidence weakens', () => {
    expect(allowedSequenceLength(evaluateAdmission(input()))).toBe(3);
    expect(
      allowedSequenceLength(evaluateAdmission(input({ signal: goodSignal({ directness: 'generic' }) }))),
    ).toBe(2);
    expect(allowedSequenceLength(evaluateAdmission(input({ signal: null })))).toBe(1);
  });

  it('allows nothing for a blocking decision', () => {
    expect(
      allowedSequenceLength(evaluateAdmission(input({ recipientTitle: 'CFO' }))),
    ).toBe(0);
  });
});
