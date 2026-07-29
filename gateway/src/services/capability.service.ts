/**
 * Reviewed product capabilities and atomic proof units.
 *
 * Selection is deliberately deterministic. Once a signal carries
 * `candidateWorkflows` and a capability carries `supported_workflows`, choosing
 * the right capability is a set intersection — not a judgement a model needs to
 * make. The same goes for proof: `allowed_capability_ids` plus comparability
 * arrays grade the fit arithmetically.
 *
 * Only `reviewed` rows are eligible at runtime. Draft rows exist so capabilities
 * can be proposed (e.g. extracted from tenants.about) without reaching a buyer
 * unread.
 */
import { supabaseAdmin } from '../lib/supabase.js';

export type RegistryStatus = 'draft' | 'reviewed' | 'archived';
export type CapabilityFit = 'exact' | 'adjacent' | 'none';
export type ProofFit = 'exact' | 'adjacent' | 'weak' | 'mismatched';

export interface Capability {
  id: string;
  tenantId: string;
  name: string;
  supportedUsers: string[];
  supportedSeniorities: string[];
  supportedWorkflows: string[];
  userAction: string | null;
  systemAction: string | null;
  output: string | null;
  notSupported: string[];
  approvedPhrases: string[];
  status: RegistryStatus;
  sourceContextVersion: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface ProofUnit {
  id: string;
  tenantId: string;
  actor: string;
  context: string | null;
  productAction: string;
  outcome: string;
  metricValue: number | null;
  metricUnit: string | null;
  sourceType: 'tenant_supplied' | 'customer_approved' | 'public_source';
  sourceUrl: string | null;
  verified: boolean;
  allowedCapabilityIds: string[];
  comparableIndustries: string[];
  comparableCompanySizes: string[];
  prohibitedTransformations: string[];
  status: RegistryStatus;
}

function mapCapability(row: Record<string, unknown>): Capability {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    name: row.name as string,
    supportedUsers: (row.supported_users as string[]) ?? [],
    supportedSeniorities: (row.supported_seniorities as string[]) ?? [],
    supportedWorkflows: (row.supported_workflows as string[]) ?? [],
    userAction: (row.user_action as string | null) ?? null,
    systemAction: (row.system_action as string | null) ?? null,
    output: (row.output as string | null) ?? null,
    notSupported: (row.not_supported as string[]) ?? [],
    approvedPhrases: (row.approved_phrases as string[]) ?? [],
    status: row.status as RegistryStatus,
    sourceContextVersion: (row.source_context_version as string | null) ?? null,
    reviewedBy: (row.reviewed_by as string | null) ?? null,
    reviewedAt: (row.reviewed_at as string | null) ?? null,
  };
}

function mapProof(row: Record<string, unknown>): ProofUnit {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    actor: row.actor as string,
    context: (row.context as string | null) ?? null,
    productAction: row.product_action as string,
    outcome: row.outcome as string,
    metricValue: row.metric_value === null ? null : Number(row.metric_value),
    metricUnit: (row.metric_unit as string | null) ?? null,
    sourceType: row.source_type as ProofUnit['sourceType'],
    sourceUrl: (row.source_url as string | null) ?? null,
    verified: !!row.verified,
    allowedCapabilityIds: (row.allowed_capability_ids as string[]) ?? [],
    comparableIndustries: (row.comparable_industries as string[]) ?? [],
    comparableCompanySizes: (row.comparable_company_sizes as string[]) ?? [],
    prohibitedTransformations: (row.prohibited_transformations as string[]) ?? [],
    status: row.status as RegistryStatus,
  };
}

// ── Reads ─────────────────────────────────────────────────────────────────────

export async function listCapabilities(
  tenantId: string,
  options: { status?: RegistryStatus } = {},
): Promise<Capability[]> {
  let query = supabaseAdmin.from('tenant_capabilities').select('*').eq('tenant_id', tenantId);
  if (options.status) query = query.eq('status', options.status);
  const { data, error } = await query.order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(mapCapability);
}

export async function listProofUnits(
  tenantId: string,
  options: { status?: RegistryStatus } = {},
): Promise<ProofUnit[]> {
  let query = supabaseAdmin.from('proof_units').select('*').eq('tenant_id', tenantId);
  if (options.status) query = query.eq('status', options.status);
  const { data, error } = await query.order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(mapProof);
}

// ── Matching (pure) ───────────────────────────────────────────────────────────

/** Loose comparison so "New-Rep Ramp" and "new rep ramp" are the same workflow. */
function canon(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function overlaps(a: string[], b: string[]): boolean {
  const setB = new Set(b.map(canon));
  return a.some((item) => setB.has(canon(item)));
}

export interface CapabilitySelection {
  capability: Capability | null;
  fit: CapabilityFit;
  /** Workflows the signal implied that no reviewed capability covers. */
  uncoveredWorkflows: string[];
  /**
   * False when the tenant has no reviewed capabilities at all, so fit means
   * nothing. Callers must not treat that as a mismatch — it is a registry that
   * has not been filled in yet, and blocking on it would break every tenant on
   * the day this ships.
   */
  evaluated: boolean;
}

/**
 * Choose the one capability that supports the buyer's work.
 *
 * Returns fit 'none' rather than the closest available option: a near miss is
 * exactly the case that produced copy forcing an unsupported capability into an
 * unrelated workflow, and the caller needs to be able to refuse.
 *
 * With no workflows to match on (an older signal, or none selected) the result is
 * 'adjacent' when the tenant has any reviewed capability at all — we cannot
 * confirm a match, but absence of data must not read as a mismatch.
 */
export function selectCapability(
  capabilities: Capability[],
  signalWorkflows: string[],
  recipientTitle?: string,
): CapabilitySelection {
  const reviewed = capabilities.filter((c) => c.status === 'reviewed');
  // Registry not populated: report it as unevaluated rather than as a mismatch.
  if (reviewed.length === 0) {
    return { capability: null, fit: 'none', uncoveredWorkflows: signalWorkflows, evaluated: false };
  }

  if (signalWorkflows.length === 0) {
    return { capability: reviewed[0] ?? null, fit: 'adjacent', uncoveredWorkflows: [], evaluated: true };
  }

  // Exact: the capability covers a workflow the signal named, and — when both
  // sides say something about who uses it — the recipient plausibly is that user.
  const byWorkflow = reviewed.filter((c) => overlaps(c.supportedWorkflows, signalWorkflows));
  if (byWorkflow.length > 0) {
    const titleMatch = recipientTitle
      ? byWorkflow.find(
          (c) => c.supportedUsers.length === 0 || overlaps(c.supportedUsers, [recipientTitle]),
        )
      : undefined;
    return {
      capability: titleMatch ?? byWorkflow[0] ?? null,
      fit: 'exact',
      uncoveredWorkflows: [],
      evaluated: true,
    };
  }

  // A workflow was named and nothing covers it. Explicitly refuse rather than
  // substituting a capability the buyer did not ask about.
  return { capability: null, fit: 'none', uncoveredWorkflows: signalWorkflows, evaluated: true };
}

export interface ProofSelection {
  proof: ProofUnit | null;
  fit: ProofFit;
  /** Why the proof was omitted, when it was. */
  reason?: string;
}

/**
 * Admit at most one proof unit for the selected capability.
 *
 * Grades rather than gates: 'exact' when the proof is scoped to this capability
 * and comparable on industry or company size, 'adjacent' when it is scoped to
 * the capability but not obviously comparable, 'weak' when it is generic
 * credibility. Weak and mismatched proof is omitted — vague proof was measurably
 * worse than none, because it invites the model to imply a result it cannot show.
 */
export function selectProof(
  proofUnits: ProofUnit[],
  capabilityId: string | null,
  recipient: { industry?: string; companySize?: string } = {},
): ProofSelection {
  const reviewed = proofUnits.filter((p) => p.status === 'reviewed');
  if (reviewed.length === 0) return { proof: null, fit: 'weak', reason: 'no_reviewed_proof' };
  if (!capabilityId) return { proof: null, fit: 'mismatched', reason: 'no_capability_selected' };

  const scoped = reviewed.filter((p) => p.allowedCapabilityIds.includes(capabilityId));
  if (scoped.length === 0) {
    return { proof: null, fit: 'mismatched', reason: 'no_proof_for_capability' };
  }

  const comparable = scoped.find(
    (p) =>
      (recipient.industry && overlaps(p.comparableIndustries, [recipient.industry])) ||
      (recipient.companySize && overlaps(p.comparableCompanySizes, [recipient.companySize])),
  );
  if (comparable) return { proof: comparable, fit: 'exact' };

  // Scoped to the right capability but comparability is unproven. Usable as
  // secondary credibility, not as a promise of the same result.
  return { proof: scoped[0] ?? null, fit: 'adjacent' };
}

/**
 * Prompt lines for the selected capability.
 *
 * The mechanism is stated in parts, and `not_supported` is rendered as a hard
 * boundary — this is what replaces `tenants.about` as the model's account of
 * what the product does.
 */
export function capabilityToLines(capability: Capability): string[] {
  const lines = [`Product capability to reference (the ONLY one you may claim): ${capability.name}`];
  if (capability.userAction) lines.push(`What the user does: ${capability.userAction}`);
  if (capability.systemAction) lines.push(`What the product does: ${capability.systemAction}`);
  if (capability.output) lines.push(`What they get: ${capability.output}`);
  if (capability.supportedWorkflows.length) {
    lines.push(`Supported work: ${capability.supportedWorkflows.join('; ')}`);
  }
  if (capability.notSupported.length) {
    lines.push(
      `NOT SUPPORTED — never claim or imply the product does any of these: ${capability.notSupported.join('; ')}`,
    );
  }
  if (capability.approvedPhrases.length) {
    lines.push(`Approved wording you may reuse: ${capability.approvedPhrases.join(' | ')}`);
  }
  return lines;
}

/** Prompt lines for an admitted proof unit, preserving every atomic part. */
export function proofToLines(proof: ProofUnit, fit: ProofFit): string[] {
  const metric = proof.metricValue !== null ? ` ${proof.metricValue}${proof.metricUnit ? ` ${proof.metricUnit}` : ''}` : '';
  const lines = [
    `Proof you may cite: ${proof.actor}${proof.context ? ` (${proof.context})` : ''} — ${proof.productAction} → ${proof.outcome}${metric}`,
    'State the proof exactly as written. Do not change the actor, the action, the outcome, the number or its unit.',
  ];
  if (fit === 'adjacent') {
    lines.push(
      'This proof is only partly comparable to this prospect. Use it as credibility, and do not promise the same result.',
    );
  }
  if (proof.prohibitedTransformations.length) {
    lines.push(
      `Never restate this proof as any of the following: ${proof.prohibitedTransformations.join('; ')}`,
    );
  }
  return lines;
}
