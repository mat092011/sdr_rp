import { describe, expect, it, beforeEach } from 'bun:test';
import {
  resolveGenerationEvidence,
  buildContextLines,
  type EvidenceLoaders,
} from '../src/services/generation-evidence.service.js';
import type { Capability, ProofUnit } from '../src/services/capability.service.js';
import type { BuyerSegment } from '../src/services/buyer-segment.service.js';
import type { TenantContext } from '../src/types/index.js';

/**
 * The orchestrator all three generation entry points call.
 *
 * Every part of this was unit-tested in isolation and the composition was not,
 * which is where the defects were: selection returned the right answer while
 * the guidance layer stayed silent about it, and an empty registry produced a
 * prompt with no product description at all. Both were only visible end to end.
 *
 * DB-free per the testing convention: the five reads are passed in, and the
 * request carries no researchRunId, which is the one other path that would
 * reach Postgres (signal-context.service returns early without it).
 */

let capabilities: Capability[] = [];
let proofUnits: ProofUnit[] = [];
let segments: BuyerSegment[] = [];

const loaders: EvidenceLoaders = {
  listCapabilities: async (_t, o = {}) =>
    o.status ? capabilities.filter((c) => c.status === o.status) : capabilities,
  listProofUnits: async (_t, o = {}) =>
    o.status ? proofUnits.filter((p) => p.status === o.status) : proofUnits,
  listBuyerSegments: async (_t, o = {}) =>
    o.status ? segments.filter((s) => s.status === o.status) : segments,
  listAccountNotes: async () => [],
  getAccountActivity: async () => ({
    draftCount: 0,
    recipients: [],
    capabilitiesUsed: [],
    daysSinceLast: null,
  }),
};

function tenant(over: Partial<TenantContext> = {}): TenantContext {
  return {
    id: 't1',
    name: 'Acme',
    about: 'Acme is a best-in-class platform. Customers cut ramp time by 40%.',
    plan: 'pro',
    settings: { features: {} },
    ...over,
  } as TenantContext;
}

function cap(over: Partial<Capability> = {}): Capability {
  return {
    id: 'cap-1',
    tenantId: 't1',
    name: 'Ramp tracking',
    supportedUsers: ['vp of sales'],
    supportedSeniorities: ['vp'],
    supportedWorkflows: ['new rep ramp'],
    userAction: 'marks a rep as ramping',
    systemAction: 'tracks their first 90 days',
    output: 'a weekly ramp scorecard',
    notSupported: [],
    approvedPhrases: [],
    requiresLeadTimeDays: null,
    requiresProof: false,
    status: 'reviewed',
    sourceContextVersion: null,
    reviewedBy: null,
    reviewedAt: null,
    ...over,
  };
}

const NOW = new Date('2026-08-03T00:00:00.000Z');

const REQUEST = {
  prospectName: 'Jordan Blake',
  prospectTitle: 'VP of Sales',
  prospectCompany: 'Globex',
  signal: 'They posted 12 new SDR roles.',
};

beforeEach(() => {
  capabilities = [];
  proofUnits = [];
  segments = [];
});

describe('resolveGenerationEvidence — empty registry', () => {
  it('never blocks', async () => {
    const ev = await resolveGenerationEvidence(tenant(), 'u1', REQUEST, NOW, loaders);
    expect(ev.shouldSuppress).toBe(false);
    expect(ev.gateEnabled).toBe(false);
    expect(ev.capability.evaluated).toBe(false);
  });

  it('supplies the unreviewed background rather than nothing', async () => {
    const ev = await resolveGenerationEvidence(tenant(), 'u1', REQUEST, NOW, loaders);
    const context = buildContextLines(REQUEST, ev, null);

    expect(ev.unreviewedBackground).toContain('best-in-class');
    expect(context).toContain('UNREVIEWED COMPANY BACKGROUND');
    expect(context).toContain('best-in-class');
    // The label is the entire mitigation, so it has to be in there with it.
    expect(context).toContain('Do not quote any number');
  });

  it('drops the contradicting "keep it short" instruction while the fallback is present', async () => {
    const ev = await resolveGenerationEvidence(tenant(), 'u1', REQUEST, NOW, loaders);
    expect(buildContextLines(REQUEST, ev, null)).not.toContain('keep the message short');
  });

  it('says so when there is no background either', async () => {
    const ev = await resolveGenerationEvidence(tenant({ about: null }), 'u1', REQUEST, NOW, loaders);
    const context = buildContextLines(REQUEST, ev, null);
    expect(ev.unreviewedBackground).toBe('');
    expect(context).not.toContain('UNREVIEWED COMPANY BACKGROUND');
    expect(context).toContain('keep the message short');
  });

  it('names the one thing worth doing', async () => {
    const ev = await resolveGenerationEvidence(tenant(), 'u1', REQUEST, NOW, loaders);
    expect(ev.guidance.map((g) => g.code)).toContain('registry_empty');
  });
});

describe('resolveGenerationEvidence — draft rows', () => {
  it('points at a fitting draft without needing a reviewed segment', async () => {
    // The bug this pins: fit used to require a reviewed segment linking the
    // draft, so the advice only reached tenants who had already done the work.
    capabilities = [cap({ status: 'draft' })];

    const ev = await resolveGenerationEvidence(tenant(), 'u1', REQUEST, NOW, loaders);
    const approve = ev.guidance.find((g) => g.code === 'approve_capability');
    expect(approve?.detail).toBe('Ramp tracking');
  });

  it('stops calling the registry empty once a row exists', async () => {
    capabilities = [cap({ status: 'draft' })];
    const ev = await resolveGenerationEvidence(tenant(), 'u1', REQUEST, NOW, loaders);

    expect(ev.guidance.map((g) => g.code)).not.toContain('registry_empty');
    // A draft is not usable, so there is still no approved claim to make — but
    // the tenant is no longer in the strictly-empty state, so no raw prose.
    expect(ev.unreviewedBackground).toBe('');
  });
});

describe('resolveGenerationEvidence — reviewed rows', () => {
  it('replaces the fallback with the capability once one is reviewed', async () => {
    capabilities = [cap()];

    const ev = await resolveGenerationEvidence(tenant(), 'u1', REQUEST, NOW, loaders);
    const context = buildContextLines(REQUEST, ev, null);

    expect(ev.capabilityName).toBe('Ramp tracking');
    expect(context).toContain('Ramp tracking');
    expect(context).toContain('a weekly ramp scorecard');
    expect(context).not.toContain('UNREVIEWED COMPANY BACKGROUND');
    expect(context).not.toContain('best-in-class');
    expect(ev.tenantContextLine).toContain('Claim nothing beyond it');
  });

  it('offers the reviewed set as a menu when none of them matched', async () => {
    // Two rows, because one reviewed capability is selected outright by the
    // single_reviewed rule — there is nothing to choose between.
    capabilities = [
      cap({ id: 'c1', name: 'Stock counts', supportedUsers: ['warehouse staff'], supportedWorkflows: ['stock counts'] }),
      cap({ id: 'c2', name: 'Route planning', supportedUsers: ['drivers'], supportedWorkflows: ['route planning'] }),
    ];

    const ev = await resolveGenerationEvidence(
      tenant(),
      'u1',
      { ...REQUEST, prospectTitle: 'Chief Financial Officer' },
      NOW,
      loaders,
    );

    expect(ev.capability.capability).toBeNull();
    // Reviewed rows exist, so the model gets a bounded set of approved claims
    // rather than the marketing prose it would previously have mined.
    expect(ev.capabilityLines.join('\n')).toContain('Approved product capabilities');
    expect(ev.unreviewedBackground).toBe('');
  });
});

describe('resolveGenerationEvidence — the admission gate stays off', () => {
  it('computes a verdict but never suppresses while the flag is off', async () => {
    const ev = await resolveGenerationEvidence(
      tenant(),
      'u1',
      { ...REQUEST, prospectTitle: 'Office Manager' },
      NOW,
      loaders,
    );
    expect(ev.admission.status).toBeDefined();
    expect(ev.shouldSuppress).toBe(false);
  });

  it('suppresses a blocking verdict only when the tenant opted in', async () => {
    const opted = tenant({ settings: { features: { admissionGate: true } } } as Partial<TenantContext>);
    const ev = await resolveGenerationEvidence(opted, 'u1', REQUEST, NOW, loaders);
    expect(ev.gateEnabled).toBe(true);
    expect(ev.shouldSuppress).toBe(ev.admission.blocking);
  });
});
