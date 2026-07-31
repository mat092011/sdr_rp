/**
 * Scores whether a campaign has the context Generate needs, and says which gap
 * to close first.
 *
 * The audited production and staging campaigns had every structured field empty
 * while the page gave no indication that mattered. Sellers then blamed the copy
 * for problems the copy could not have solved — the model was inferring a
 * product from a marketing paragraph because nothing else was there.
 *
 * Two rules shaped this:
 *
 * 1. **Not everything is required.** Demanding every field before generating
 *    would be worse than the current state. Only checks marked `blocking` stop
 *    good output; the rest are graded as improvements.
 * 2. **Order by leverage, not by form layout.** A campaign missing both a tone
 *    preference and any product capability should be told about the capability.
 *
 * Pure so it can be tested without a database.
 */
import type { CampaignContext } from './campaign.service.js';
import type { Capability, ProofUnit } from './capability.service.js';

export type ReadinessSeverity = 'blocking' | 'important' | 'optional';

export interface ReadinessCheck {
  key: string;
  passed: boolean;
  severity: ReadinessSeverity;
  /** Why it matters, in terms of what the copy can or cannot do without it. */
  impact: string;
}

export interface CampaignReadiness {
  /** 0–100 over weighted checks. Presentational; the gaps are the useful part. */
  score: number;
  checks: ReadinessCheck[];
  /** Failed checks, most consequential first. */
  gaps: ReadinessCheck[];
  /** True when at least one blocking check fails. */
  hasBlockingGap: boolean;
  /** Workflows a reviewed capability covers, so copy can address them. */
  coveredWorkflows: string[];
  /** Reviewed capabilities with no proof scoped to them. */
  capabilitiesWithoutProof: string[];
}

const WEIGHTS: Record<ReadinessSeverity, number> = {
  blocking: 3,
  important: 2,
  optional: 1,
};

function nonEmpty(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export function evaluateCampaignReadiness(
  context: CampaignContext | null | undefined,
  goal: string | null | undefined,
  capabilities: Capability[],
  proofUnits: ProofUnit[],
): CampaignReadiness {
  const ctx = context ?? null;
  const reviewedCaps = capabilities.filter((c) => c.status === 'reviewed');
  const reviewedProof = proofUnits.filter((p) => p.status === 'reviewed');

  const coveredWorkflows = [...new Set(reviewedCaps.flatMap((c) => c.supportedWorkflows))];

  // A capability nothing can substantiate still produces honest copy — it just
  // cannot cite a result. Worth surfacing, not worth blocking on.
  const capabilitiesWithoutProof = reviewedCaps
    .filter((cap) => !reviewedProof.some((p) => p.allowedCapabilityIds.includes(cap.id)))
    .map((cap) => cap.name);

  const checks: ReadinessCheck[] = [
    {
      key: 'goal',
      passed: nonEmpty(goal),
      severity: 'blocking',
      impact: 'without_goal',
    },
    {
      // The single highest-leverage field: without it the model picks the most
      // prominent phrase in the tenant narrative instead of the right capability.
      key: 'capabilities',
      passed: reviewedCaps.length > 0,
      severity: 'blocking',
      impact: 'without_capabilities',
    },
    {
      key: 'workflows',
      passed: coveredWorkflows.length > 0,
      severity: 'blocking',
      impact: 'without_workflows',
    },
    {
      key: 'icpTitles',
      passed: (ctx?.icp?.titles?.length ?? 0) > 0,
      severity: 'important',
      impact: 'without_icp_titles',
    },
    {
      key: 'proof',
      passed: reviewedProof.length > 0,
      severity: 'important',
      impact: 'without_proof',
    },
    {
      key: 'painPoints',
      passed: (ctx?.painPoints?.length ?? 0) > 0,
      severity: 'important',
      impact: 'without_pain_points',
    },
    {
      key: 'productDescription',
      passed: nonEmpty(ctx?.productDescription),
      severity: 'optional',
      impact: 'without_product_description',
    },
    {
      key: 'objections',
      passed: (ctx?.commonObjections?.length ?? 0) > 0,
      severity: 'optional',
      impact: 'without_objections',
    },
    {
      key: 'tone',
      passed: nonEmpty(ctx?.toneStyle),
      severity: 'optional',
      impact: 'without_tone',
    },
  ];

  const totalWeight = checks.reduce((sum, c) => sum + WEIGHTS[c.severity], 0);
  const earned = checks.reduce((sum, c) => sum + (c.passed ? WEIGHTS[c.severity] : 0), 0);

  // Blocking first, then important, then optional — the order a seller should
  // work through them, which is not the order the form presents them in.
  const severityRank: Record<ReadinessSeverity, number> = { blocking: 0, important: 1, optional: 2 };
  const gaps = checks
    .filter((c) => !c.passed)
    .sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  return {
    score: totalWeight === 0 ? 100 : Math.round((earned / totalWeight) * 100),
    checks,
    gaps,
    hasBlockingGap: gaps.some((g) => g.severity === 'blocking'),
    coveredWorkflows,
    capabilitiesWithoutProof,
  };
}
