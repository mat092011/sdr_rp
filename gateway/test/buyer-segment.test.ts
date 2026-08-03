import { describe, expect, it } from 'bun:test';
import { accountNotesToLines, companyKey } from '../src/services/account-notes.service.js';
import {
  selectSegment,
  segmentToLines,
  seniorityBandOf,
  type BuyerSegment,
} from '../src/services/buyer-segment.service.js';

function seg(over: Partial<BuyerSegment> = {}): BuyerSegment {
  return {
    id: 'seg-vp-sales',
    tenantId: 't1',
    name: 'VP Sales, scaling team',
    buyerFunction: 'sales',
    seniority: 'vp',
    experience: 'any',
    moment: 'the Thursday pipeline review where a new rep has no next step on three deals',
    consequence: 'the quarter is called from deals nobody has qualified',
    ownedMetric: 'ramped reps per quarter',
    currentWorkaround: 'managers listen to call recordings on Sunday',
    theirWords: ['ramp', 'time to first deal'],
    neverCallIt: ['sales enablement velocity'],
    urgentWhen: 'headcount was just approved for next quarter',
    notAFitWhen: ['the team is under five reps'],
    triggerSignalTypes: ['hiring'],
    capabilityIds: ['cap-roleplay'],
    provenance: 'observed',
    evidenceNote: null,
    status: 'reviewed',
    reviewedBy: null,
    reviewedAt: null,
    ...over,
  };
}

describe('seniorityBandOf', () => {
  // Shares seniorityOf() with the admission policy so a title cannot be a VP for
  // owner-fit and a manager for segment matching.
  it('maps titles onto the same ladder the admission policy uses', () => {
    expect(seniorityBandOf('VP of Sales')).toBe('vp');
    expect(seniorityBandOf('Chief Revenue Officer')).toBe('c_level');
    expect(seniorityBandOf('Sales Manager')).toBe('manager');
    expect(seniorityBandOf('Account Executive')).toBe('ic');
  });

  it('does not read "cto" out of "director"', () => {
    expect(seniorityBandOf('Director of Sales')).toBe('director');
  });
});

describe('selectSegment', () => {
  it('matches function and seniority exactly', () => {
    const sel = selectSegment([seg()], 'VP of Sales');
    expect(sel.fit).toBe('exact');
    expect(sel.segment?.id).toBe('seg-vp-sales');
    expect(sel.evaluated).toBe(true);
  });

  // Same function at the wrong altitude still describes a shared world; a
  // same-altitude row from another department does not.
  it('prefers the right function over the right seniority', () => {
    const sel = selectSegment(
      [seg(), seg({ id: 'seg-vp-finance', buyerFunction: 'finance' })],
      'Sales Manager',
    );
    expect(sel.segment?.id).toBe('seg-vp-sales');
    expect(sel.fit).toBe('adjacent');
  });

  it('reports none rather than describing an unrelated function', () => {
    const sel = selectSegment([seg()], 'VP of Engineering');
    expect(sel.segment).toBeNull();
    expect(sel.fit).toBe('none');
    expect(sel.evaluated).toBe(true);
  });

  // Absent data never blocks — the rule the whole pipeline is built on.
  it('reports an empty registry as unevaluated', () => {
    const sel = selectSegment([], 'VP of Sales');
    expect(sel.evaluated).toBe(false);
    expect(sel.segment).toBeNull();
  });

  it('ignores draft rows', () => {
    expect(selectSegment([seg({ status: 'draft' })], 'VP of Sales').evaluated).toBe(false);
  });

  it('breaks ties on a signal type the segment names as a trigger', () => {
    const sel = selectSegment(
      [seg({ id: 'seg-generic', triggerSignalTypes: [] }), seg({ id: 'seg-hiring', triggerSignalTypes: ['hiring'] })],
      'VP of Sales',
      ['hiring'],
    );
    expect(sel.segment?.id).toBe('seg-hiring');
  });

  it('needs a title to match on', () => {
    expect(selectSegment([seg()], undefined).segment).toBeNull();
  });
});

describe('segmentToLines', () => {
  // The safety property. Removing tenants.about because it is unfalsifiable
  // marketing, then filling this table from imagination, rebuilds the same trap.
  it('states an observed moment as fact', () => {
    const text = segmentToLines(seg(), 'exact').join('\n');
    expect(text).toContain('you may state this');
    expect(text).not.toContain('NOT confirmed');
  });

  it('renders a hypothesis as a conditional the recipient can deny', () => {
    const text = segmentToLines(seg({ provenance: 'hypothesis' }), 'exact').join('\n');
    expect(text).toContain('NOT confirmed');
    expect(text).toContain('never as a fact about them');
  });

  it('treats operator experience as unconfirmed too', () => {
    const text = segmentToLines(seg({ provenance: 'operator_experience' }), 'exact').join('\n');
    expect(text).toContain('NOT confirmed');
  });

  it('carries the anti-persona as a drop instruction', () => {
    const text = segmentToLines(seg(), 'exact').join('\n');
    expect(text).toContain('does NOT apply when');
    expect(text).toContain('under five reps');
  });

  it('forbids the outsider vocabulary and offers theirs', () => {
    const text = segmentToLines(seg(), 'exact').join('\n');
    expect(text).toContain('NEVER call it');
    expect(text).toContain('sales enablement velocity');
    expect(text).toContain('time to first deal');
  });

  // Timing without an event is how the no-signal case invented one.
  it('offers timing without asserting the buyer is in that situation', () => {
    const text = segmentToLines(seg(), 'exact').join('\n');
    expect(text).toContain('never assert they are');
  });

  it('marks an adjacent match as background', () => {
    const text = segmentToLines(seg(), 'adjacent').join('\n');
    expect(text).toContain('different level of seniority');
  });

  it('acknowledges the incumbent workaround', () => {
    const text = segmentToLines(seg(), 'exact').join('\n');
    expect(text).toContain('do not disparage it');
  });
});


describe('account notes', () => {
  // Not a CRM. The only identifier available without an integration is a company
  // name someone typed, so matching has to survive how people actually type them.
  it('finds the same company however it was typed', () => {
    expect(companyKey('Acme, Inc.')).toBe(companyKey('acme inc'));
    expect(companyKey('ScaleForge GmbH')).toBe(companyKey('scaleforge'));
    expect(companyKey('  Foo   Bar Ltd  ')).toBe(companyKey('Foo Bar'));
  });

  it('keeps genuinely different companies apart', () => {
    expect(companyKey('Acme')).not.toBe(companyKey('Acme Health'));
  });

  it('renders nothing when there is no history', () => {
    expect(accountNotesToLines([])).toEqual([]);
  });

  // A recorded reply is the buyer's own words, which outranks anything inferred
  // about them — so it is labelled rather than flattened into a list.
  it('marks a recorded reply as the buyer\'s own words', () => {
    const text = accountNotesToLines([
      { id: '1', company: 'Acme', kind: 'reply', note: 'said budget reopens in Q3', createdAt: 'x' },
    ]).join('\n');
    expect(text).toContain('their words');
    expect(text).toContain('budget reopens');
  });

  it('forbids quoting internal notes back at the buyer', () => {
    const text = accountNotesToLines([
      { id: '1', company: 'Acme', kind: 'fact', note: 'runs on HubSpot', createdAt: 'x' },
    ]).join('\n');
    expect(text).toContain('Do not quote them back');
  });
});
