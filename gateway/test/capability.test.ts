import { describe, expect, it } from 'bun:test';
import {
  filterByPrerequisites,
  relates,
  selectCapability,
  selectProof,
  capabilityToLines,
  proofToLines,
  type Capability,
  type ProofUnit,
} from '../src/services/capability.service.js';

function cap(over: Partial<Capability> = {}): Capability {
  return {
    id: 'cap-roleplay',
    tenantId: 't1',
    name: 'Manager-led role-play practice',
    supportedUsers: ['Sales Manager', 'Enablement'],
    supportedSeniorities: ['manager', 'director'],
    supportedWorkflows: ['new-rep ramp', 'pre-call practice'],
    userAction: 'A manager runs a practice scenario',
    systemAction: 'The product simulates the call',
    output: 'A completed practice interaction and coaching notes',
    notSupported: ['CRM governance', 'forecast calculation'],
    approvedPhrases: ['manager-led role-play'],
    status: 'reviewed',
    sourceContextVersion: null,
    reviewedBy: null,
    reviewedAt: null,
    ...over,
  };
}

function proof(over: Partial<ProofUnit> = {}): ProofUnit {
  return {
    id: 'proof-ramp',
    tenantId: 't1',
    actor: 'B2B software sales team',
    context: 'new-rep onboarding',
    productAction: 'manager-led role-play before live calls',
    outcome: 'reduced ramp time',
    metricValue: 18,
    metricComparator: null,
    metricUnit: 'days',
    sourceType: 'tenant_supplied',
    sourceUrl: null,
    verified: true,
    allowedCapabilityIds: ['cap-roleplay'],
    comparableIndustries: ['B2B software'],
    comparableCompanySizes: ['201-500'],
    prohibitedTransformations: ['revenue impact', 'forecast improvement'],
    status: 'reviewed',
    ...over,
  };
}

describe('selectCapability', () => {
  it('matches on workflow overlap', () => {
    const sel = selectCapability([cap()], ['new-rep ramp']);
    expect(sel.fit).toBe('exact');
    expect(sel.capability?.id).toBe('cap-roleplay');
    expect(sel.evaluated).toBe(true);
  });

  it('matches case- and punctuation-insensitively', () => {
    expect(selectCapability([cap()], ['New-Rep  Ramp']).fit).toBe('exact');
    expect(selectCapability([cap({ supportedWorkflows: ['new rep ramp'] })], ['new-rep-ramp']).fit).toBe('exact');
  });

  // The failure this exists to prevent: a signal about role-play practice being
  // answered with an unrelated capability because it was the only one available.
  it('refuses rather than substituting an unrelated capability', () => {
    const sel = selectCapability([cap({ supportedWorkflows: ['outbound email writing'] })], ['new-rep ramp']);
    expect(sel.fit).toBe('none');
    expect(sel.capability).toBeNull();
    expect(sel.uncoveredWorkflows).toEqual(['new-rep ramp']);
    expect(sel.evaluated).toBe(true);
  });

  // Registry not filled in yet must be distinguishable from a real mismatch,
  // or every tenant would be blocked the day this ships.
  it('reports an empty registry as unevaluated, not a mismatch', () => {
    const sel = selectCapability([], ['new-rep ramp']);
    expect(sel.evaluated).toBe(false);
    expect(sel.capability).toBeNull();
  });

  it('ignores draft and archived rows', () => {
    const sel = selectCapability([cap({ status: 'draft' }), cap({ id: 'c2', status: 'archived' })], ['new-rep ramp']);
    expect(sel.evaluated).toBe(false);
  });

  it('falls back to adjacent when the signal names no workflow', () => {
    const sel = selectCapability([cap()], []);
    expect(sel.fit).toBe('adjacent');
    expect(sel.capability?.id).toBe('cap-roleplay');
  });

  // The registry's whole point is that the buyer hears about the one capability
  // that serves their work. With several reviewed rows and nothing to match on,
  // returning the first was arbitrary — and being arbitrary with confidence is
  // what pitched whichever capability happened to be created first to everyone.
  it('names no capability when several are reviewed and nothing disambiguates', () => {
    const sel = selectCapability([cap(), cap({ id: 'cap-research', name: 'Prospect research' })], []);
    expect(sel.capability).toBeNull();
    expect(sel.fit).toBe('adjacent');
    // Still evaluated, and still non-blocking: the caller falls back to general
    // company context rather than refusing to write.
    expect(sel.evaluated).toBe(true);
  });

  it('uses the recipient title to disambiguate when no workflow was named', () => {
    const sel = selectCapability(
      [
        cap({ supportedUsers: ['Sales Manager'] }),
        cap({ id: 'cap-research', name: 'Prospect research', supportedUsers: ['SDR'] }),
      ],
      [],
      'Sales Manager',
    );
    expect(sel.capability?.id).toBe('cap-roleplay');
    expect(sel.fit).toBe('adjacent');
  });

  it('still names none when the title matches more than one', () => {
    const sel = selectCapability(
      [
        cap({ supportedUsers: ['Sales Manager'] }),
        cap({ id: 'cap-research', name: 'Prospect research', supportedUsers: ['Sales Manager'] }),
      ],
      [],
      'Sales Manager',
    );
    expect(sel.capability).toBeNull();
  });

  it('prefers a capability whose supported users match the recipient', () => {
    const other = cap({ id: 'cap-b', supportedUsers: ['VP Sales'], supportedWorkflows: ['new-rep ramp'] });
    const sel = selectCapability([cap({ supportedUsers: ['Enablement'] }), other], ['new-rep ramp'], 'VP Sales');
    expect(sel.capability?.id).toBe('cap-b');
  });
});

describe('selectProof', () => {
  it('rates industry-comparable proof as exact', () => {
    const sel = selectProof([proof()], 'cap-roleplay', { industry: 'B2B software' });
    expect(sel.fit).toBe('exact');
    expect(sel.proof?.id).toBe('proof-ramp');
  });

  it('rates company-size-comparable proof as exact', () => {
    expect(selectProof([proof()], 'cap-roleplay', { companySize: '201-500' }).fit).toBe('exact');
  });

  it('rates scoped but uncomparable proof as adjacent', () => {
    const sel = selectProof([proof()], 'cap-roleplay', { industry: 'Healthcare' });
    expect(sel.fit).toBe('adjacent');
    expect(sel.proof).not.toBeNull();
  });

  // Proof scoped to a different capability must not be attached to this claim —
  // that is how a ramp-time result becomes a forecast-quality promise.
  it('omits proof scoped to a different capability', () => {
    const sel = selectProof([proof({ allowedCapabilityIds: ['cap-other'] })], 'cap-roleplay');
    expect(sel.fit).toBe('mismatched');
    expect(sel.proof).toBeNull();
    expect(sel.reason).toBe('no_proof_for_capability');
  });

  // 'none' is absence, distinct from proof that exists and graded badly. The
  // dashboard reported every tenant with an empty library as having weak proof,
  // which reads as a quality problem rather than an unfilled library.
  it('reports no capability to scope to as absence, not a mismatch', () => {
    const sel = selectProof([proof()], null);
    expect(sel.fit).toBe('none');
    expect(sel.reason).toBe('no_capability_selected');
  });

  it('reports an empty proof library as absence', () => {
    const sel = selectProof([], 'cap-roleplay');
    expect(sel.fit).toBe('none');
    expect(sel.reason).toBe('no_reviewed_proof');
  });

  it('ignores unreviewed proof', () => {
    expect(selectProof([proof({ status: 'draft' })], 'cap-roleplay').fit).toBe('none');
  });

  // Proof that exists but does not fit the capability stays 'mismatched': there
  // was something to grade and it failed, which is a different message.
  it('still reports scoped-out proof as mismatched', () => {
    const sel = selectProof([proof({ allowedCapabilityIds: ['cap-other'] })], 'cap-roleplay');
    expect(sel.fit).toBe('mismatched');
    expect(sel.reason).toBe('no_proof_for_capability');
  });
});

describe('relates', () => {
  // Exact equality after canonicalisation is why capability selection failed in
  // every measured run: the two sides are authored by people who never see each
  // other's wording, so a match was a coincidence.
  it('matches the cases exact equality missed', () => {
    expect(relates('SDR Manager', 'SDR/BDR managers')).toBe(true);
    expect(relates('rep ramp', 'new rep ramp')).toBe(true);
    expect(relates('new-rep ramp', 'new rep ramp')).toBe(true);
    expect(relates('call review', 'call reviews')).toBe(true);
  });

  it('still refuses things that merely share a word', () => {
    expect(relates('outbound email writing', 'inbound lead routing')).toBe(false);
    expect(relates('quota planning', 'territory coverage')).toBe(false);
    expect(relates('sales', 'engineering')).toBe(false);
  });

  it('is not fooled by filler words alone', () => {
    expect(relates('the team process', 'the work process')).toBe(false);
  });

  it('handles empty and junk input', () => {
    expect(relates('', 'ramp')).toBe(false);
    expect(relates('---', 'ramp')).toBe(false);
  });
});

describe('selectCapability with a segment link', () => {
  // The link is an editor ticking a box. Routing it through the workflow matcher
  // meant a capability with no supported_workflows silently dropped out, so the
  // admin UI's checkboxes did nothing at all.
  it('uses a linked capability even when it declares no workflows', () => {
    const linked = cap({ id: 'cap-linked', name: 'Role-play', supportedWorkflows: [] });
    const other = cap({ id: 'cap-other', name: 'Research' });
    const sel = selectCapability([linked, other], [], 'SDR Manager', ['cap-linked']);
    expect(sel.capability?.id).toBe('cap-linked');
    expect(sel.mode).toBe('segment_link');
    expect(sel.fit).toBe('exact');
  });

  it('prefers a signal workflow match over the link', () => {
    const linked = cap({ id: 'cap-linked', supportedWorkflows: [] });
    const byFlow = cap({ id: 'cap-flow', supportedWorkflows: ['new rep ramp'] });
    const sel = selectCapability([linked, byFlow], ['new-rep ramp'], 'SDR Manager', ['cap-linked']);
    expect(sel.capability?.id).toBe('cap-flow');
    expect(sel.mode).toBe('signal_workflow');
  });

  // Better than refusing: the seller said this capability serves this buyer.
  it('falls back to the link when the named workflow is uncovered', () => {
    const linked = cap({ id: 'cap-linked', supportedWorkflows: ['role play'] });
    const sel = selectCapability([linked], ['payroll consolidation'], 'SDR Manager', ['cap-linked']);
    expect(sel.capability?.id).toBe('cap-linked');
    expect(sel.mode).toBe('segment_link');
    expect(sel.fit).toBe('adjacent');
  });

  it('reports the mode when nothing could be chosen', () => {
    const sel = selectCapability([cap({ id: 'a' }), cap({ id: 'b' })], [], undefined, []);
    expect(sel.capability).toBeNull();
    expect(sel.mode).toBe('none');
  });
});

describe('proof metric comparator', () => {
  // "almost 2x" had nowhere to live but the unit, so the email either dropped
  // the hedge and claimed an exact 2x nobody reported, or rendered it twice.
  it('renders the hedge and forbids rounding it away', () => {
    const text = proofToLines(proof({ metricValue: 2, metricComparator: 'almost', metricUnit: 'x' }), 'exact').join('\n');
    expect(text).toContain('almost 2 x');
    expect(text).toContain('Never drop it');
  });

  it('says nothing extra when the number is exact', () => {
    const text = proofToLines(proof({ metricValue: 18, metricUnit: 'days' }), 'exact').join('\n');
    expect(text).toContain('18 days');
    expect(text).not.toContain('Never drop it');
  });
});

describe('capabilityToLines', () => {
  it('states the mechanism in parts', () => {
    const text = capabilityToLines(cap()).join('\n');
    expect(text).toContain('Manager-led role-play practice');
    expect(text).toContain('A manager runs a practice scenario');
    expect(text).toContain('The product simulates the call');
  });

  // The boundary has to read as a prohibition, since bridging an unsupported
  // workflow is the specific failure being prevented.
  it('renders notSupported as a prohibition', () => {
    const line = capabilityToLines(cap()).find((l) => l.includes('NOT SUPPORTED'));
    expect(line).toBeDefined();
    expect(line).toContain('forecast calculation');
  });

  it('omits absent optional fields', () => {
    const text = capabilityToLines(
      cap({ userAction: null, systemAction: null, output: null, notSupported: [], approvedPhrases: [] }),
    ).join('\n');
    expect(text).not.toContain('NOT SUPPORTED');
    expect(text).not.toContain('What the user does');
  });
});

describe('proofToLines', () => {
  it('preserves every atomic part including the metric and unit', () => {
    const text = proofToLines(proof(), 'exact').join('\n');
    expect(text).toContain('B2B software sales team');
    expect(text).toContain('manager-led role-play before live calls');
    expect(text).toContain('reduced ramp time');
    expect(text).toContain('18 days');
  });

  it('forbids the listed restatements', () => {
    const line = proofToLines(proof(), 'exact').find((l) => l.includes('Never restate'));
    expect(line).toContain('forecast improvement');
  });

  it('warns against promising the same result for adjacent proof', () => {
    expect(proofToLines(proof(), 'adjacent').join('\n')).toContain('do not promise the same result');
  });

  it('does not add that warning for exact proof', () => {
    expect(proofToLines(proof(), 'exact').join('\n')).not.toContain('do not promise the same result');
  });

  it('handles proof with no metric', () => {
    const text = proofToLines(proof({ metricValue: null, metricUnit: null }), 'exact').join('\n');
    expect(text).toContain('reduced ramp time');
    expect(text).not.toContain('null');
  });
});


describe('filterByPrerequisites', () => {
  const now = new Date('2026-08-01T00:00:00Z');

  // The historical workflow's biggest structural win: a capability needing
  // runway steps aside when there isn't any, and a different one is pitched.
  it('drops a capability whose lead time the event cannot meet', () => {
    const long = cap({ id: 'cap-long', name: 'Long lead', requiresLeadTimeDays: 90 });
    const short = cap({ id: 'cap-short', name: 'Short lead' });
    const r = filterByPrerequisites([long, short], { eventDate: '2026-08-20', hasProof: true, now });
    expect(r.eligible.map((c) => c.id)).toEqual(['cap-short']);
    expect(r.skipped[0]).toMatchObject({ name: 'Long lead', reason: 'lead_time', requiredDays: 90 });
    expect(r.skipped[0]?.daysUntilEvent).toBe(19);
  });

  it('keeps it when the lead time is met', () => {
    const long = cap({ id: 'cap-long', requiresLeadTimeDays: 90 });
    const r = filterByPrerequisites([long], { eventDate: '2026-12-01', hasProof: true, now });
    expect(r.eligible).toHaveLength(1);
    expect(r.skipped).toEqual([]);
  });

  it('ignores lead time when the signal carries no date', () => {
    const long = cap({ requiresLeadTimeDays: 90 });
    expect(filterByPrerequisites([long], { hasProof: true, now }).eligible).toHaveLength(1);
  });

  it('drops a proof-dependent capability when no proof is available', () => {
    const needsProof = cap({ id: 'cap-proof', name: 'Needs proof', requiresProof: true });
    const standalone = cap({ id: 'cap-plain' });
    const r = filterByPrerequisites([needsProof, standalone], { hasProof: false, now });
    expect(r.eligible.map((c) => c.id)).toEqual(['cap-plain']);
    expect(r.skipped[0]).toMatchObject({ name: 'Needs proof', reason: 'needs_proof' });
  });

  // Guidance, never a gate. Refusing to write because every prerequisite failed
  // would trade a weaker email for no email, and that is the seller's call.
  it('hands back the full set rather than emptying it', () => {
    const a = cap({ id: 'a', requiresProof: true });
    const b = cap({ id: 'b', requiresProof: true });
    const r = filterByPrerequisites([a, b], { hasProof: false, now });
    expect(r.eligible).toHaveLength(2);
    expect(r.skipped).toHaveLength(2);
  });
});
