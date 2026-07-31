import { describe, expect, it } from 'bun:test';
import { evaluateCampaignReadiness } from '../src/services/campaign-readiness.service.js';
import { EMPTY_CONTEXT, type CampaignContext } from '../src/services/campaign.service.js';
import type { Capability, ProofUnit } from '../src/services/capability.service.js';

function cap(over: Partial<Capability> = {}): Capability {
  return {
    id: 'cap-1',
    tenantId: 't1',
    name: 'Manager-led role-play',
    supportedUsers: ['Sales Manager'],
    supportedSeniorities: ['manager'],
    supportedWorkflows: ['new-rep ramp'],
    userAction: null,
    systemAction: null,
    output: null,
    notSupported: [],
    approvedPhrases: [],
    status: 'reviewed',
    sourceContextVersion: null,
    reviewedBy: null,
    reviewedAt: null,
    ...over,
  };
}

function proof(over: Partial<ProofUnit> = {}): ProofUnit {
  return {
    id: 'proof-1',
    tenantId: 't1',
    actor: 'A sales team',
    context: null,
    productAction: 'role-play',
    outcome: 'faster ramp',
    metricValue: null,
    metricUnit: null,
    sourceType: 'tenant_supplied',
    sourceUrl: null,
    verified: true,
    allowedCapabilityIds: ['cap-1'],
    comparableIndustries: [],
    comparableCompanySizes: [],
    prohibitedTransformations: [],
    status: 'reviewed',
    ...over,
  };
}

function fullContext(): CampaignContext {
  return {
    ...EMPTY_CONTEXT,
    productDescription: 'Practice tool',
    painPoints: ['inconsistent practice'],
    commonObjections: ['no time'],
    toneStyle: 'direct',
    icp: { ...EMPTY_CONTEXT.icp, titles: ['VP Sales'] },
  };
}

describe('evaluateCampaignReadiness', () => {
  // The audited campaigns looked like this: every structured field empty.
  it('flags an empty campaign as blocked', () => {
    const r = evaluateCampaignReadiness(EMPTY_CONTEXT, null, [], []);
    expect(r.hasBlockingGap).toBe(true);
    expect(r.score).toBeLessThan(20);
    expect(r.gaps.map((g) => g.key)).toContain('capabilities');
  });

  it('scores a fully-populated campaign at 100', () => {
    const r = evaluateCampaignReadiness(fullContext(), 'Book meetings', [cap()], [proof()]);
    expect(r.score).toBe(100);
    expect(r.gaps).toEqual([]);
    expect(r.hasBlockingGap).toBe(false);
  });

  // Ordering by leverage, not by form layout: a campaign missing both tone and
  // capabilities must be told about the capability.
  it('orders gaps blocking-first', () => {
    const ctx = { ...fullContext(), toneStyle: null };
    const r = evaluateCampaignReadiness(ctx, null, [], []);
    const severities = r.gaps.map((g) => g.severity);
    expect(severities[0]).toBe('blocking');
    expect(severities[severities.length - 1]).toBe('optional');
  });

  it('does not treat optional gaps as blocking', () => {
    const ctx = { ...fullContext(), toneStyle: null, commonObjections: [] };
    const r = evaluateCampaignReadiness(ctx, 'Book meetings', [cap()], [proof()]);
    expect(r.hasBlockingGap).toBe(false);
    expect(r.score).toBeLessThan(100);
  });

  it('ignores unreviewed capabilities and proof', () => {
    const r = evaluateCampaignReadiness(
      fullContext(),
      'Book meetings',
      [cap({ status: 'draft' })],
      [proof({ status: 'draft' })],
    );
    expect(r.gaps.map((g) => g.key)).toContain('capabilities');
    expect(r.gaps.map((g) => g.key)).toContain('proof');
  });

  it('reports the workflows reviewed capabilities cover', () => {
    const r = evaluateCampaignReadiness(
      fullContext(),
      'Book meetings',
      [cap(), cap({ id: 'cap-2', supportedWorkflows: ['pre-call practice', 'new-rep ramp'] })],
      [proof()],
    );
    expect(r.coveredWorkflows).toContain('new-rep ramp');
    expect(r.coveredWorkflows).toContain('pre-call practice');
    // Deduplicated across capabilities.
    expect(r.coveredWorkflows.filter((w) => w === 'new-rep ramp')).toHaveLength(1);
  });

  // A capability nothing substantiates still produces honest copy; it just
  // cannot cite a result. Surfaced, not blocked on.
  it('names capabilities that have no proof scoped to them', () => {
    const r = evaluateCampaignReadiness(
      fullContext(),
      'Book meetings',
      [cap(), cap({ id: 'cap-2', name: 'Objection drills' })],
      [proof()],
    );
    expect(r.capabilitiesWithoutProof).toEqual(['Objection drills']);
    expect(r.hasBlockingGap).toBe(false);
  });

  it('flags a capability with no workflows as a blocking workflow gap', () => {
    const r = evaluateCampaignReadiness(
      fullContext(),
      'Book meetings',
      [cap({ supportedWorkflows: [] })],
      [proof()],
    );
    expect(r.gaps.map((g) => g.key)).toContain('workflows');
    expect(r.hasBlockingGap).toBe(true);
  });

  it('treats whitespace-only text as absent', () => {
    const r = evaluateCampaignReadiness(fullContext(), '   ', [cap()], [proof()]);
    expect(r.gaps.map((g) => g.key)).toContain('goal');
  });

  it('handles a null context without throwing', () => {
    const r = evaluateCampaignReadiness(null, null, [], []);
    expect(r.hasBlockingGap).toBe(true);
    expect(r.checks.length).toBeGreaterThan(0);
  });

  it('gives every check an impact string for the UI to explain', () => {
    const r = evaluateCampaignReadiness(null, null, [], []);
    for (const check of r.checks) {
      expect(check.impact.length).toBeGreaterThan(0);
    }
  });
});
