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
import type { Selectable, Updateable } from 'kysely';
import { getDb } from '../lib/db.js';
import { createTtlCache } from '../lib/cache.js';
import type {
  ProofUnitTable,
  RegistryStatus as DbRegistryStatus,
  TenantCapabilityTable,
} from '../types/db.js';

export type RegistryStatus = DbRegistryStatus;
export type CapabilityFit = 'exact' | 'adjacent' | 'none';
/**
 * `none` is absence — nothing reviewed to draw on, or no capability to scope to.
 * `weak`/`mismatched` are judgements about proof that exists. Collapsing the two
 * made the dashboard report every tenant with an empty proof library as having
 * weak proof, which reads as a quality problem rather than an empty library.
 */
export type ProofFit = 'exact' | 'adjacent' | 'weak' | 'mismatched' | 'none';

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
  /** Days that must remain before the signal's event for this claim to be honest. */
  requiresLeadTimeDays: number | null;
  /** True when this capability's claim needs a customer result behind it. */
  requiresProof: boolean;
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
  /** Hedge the source actually used: 'almost 2x' is not 2x. */
  metricComparator: string | null;
  metricUnit: string | null;
  sourceType: 'tenant_supplied' | 'customer_approved' | 'public_source';
  sourceUrl: string | null;
  verified: boolean;
  allowedCapabilityIds: string[];
  comparableIndustries: string[];
  comparableCompanySizes: string[];
  prohibitedTransformations: string[];
  /** When a reviewer says this proof applies. Judgement the matcher cannot infer. */
  bestFit: string | null;
  /** Buyers this proof must never be shown to, however well the numbers match. */
  neverUseFor: string[];
  status: RegistryStatus;
}

function mapCapability(row: Selectable<TenantCapabilityTable>): Capability {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    supportedUsers: row.supported_users ?? [],
    supportedSeniorities: row.supported_seniorities ?? [],
    supportedWorkflows: row.supported_workflows ?? [],
    userAction: row.user_action ?? null,
    systemAction: row.system_action ?? null,
    output: row.output ?? null,
    notSupported: row.not_supported ?? [],
    approvedPhrases: row.approved_phrases ?? [],
    requiresLeadTimeDays: row.requires_lead_time_days ?? null,
    requiresProof: !!row.requires_proof,
    status: row.status,
    sourceContextVersion: row.source_context_version ?? null,
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at?.toISOString() ?? null,
  };
}

function mapProof(row: Selectable<ProofUnitTable>): ProofUnit {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    actor: row.actor,
    context: row.context ?? null,
    productAction: row.product_action,
    outcome: row.outcome,
    // numeric arrives as a string from node-postgres, unlike PostgREST.
    metricValue: row.metric_value === null ? null : Number(row.metric_value),
    metricComparator: row.metric_comparator ?? null,
    metricUnit: row.metric_unit ?? null,
    sourceType: row.source_type,
    sourceUrl: row.source_url ?? null,
    verified: !!row.verified,
    allowedCapabilityIds: row.allowed_capability_ids ?? [],
    comparableIndustries: row.comparable_industries ?? [],
    comparableCompanySizes: row.comparable_company_sizes ?? [],
    prohibitedTransformations: row.prohibited_transformations ?? [],
    bestFit: row.best_fit ?? null,
    neverUseFor: row.never_use_for ?? [],
    status: row.status,
  };
}

// ── Reads ─────────────────────────────────────────────────────────────────────

/**
 * Registries are reference data on the hottest path in the app.
 *
 * Every generation and every preflight resolves the full evidence set, and the
 * preflight runs while the prospect form is being typed into. Measured against a
 * real database that was five uncached reads per call. These rows change a few
 * times a week, by hand, through endpoints in this file — so they are cached and
 * the writes below drop the entry rather than waiting for the TTL.
 *
 * Keyed by tenant, and every underlying query still carries its own `tenant_id`
 * predicate: the cache is a second place tenant isolation could go wrong, so it
 * never holds more than one tenant's rows under one key.
 */
const capabilityCache = createTtlCache<string, Capability[]>(60_000);
const proofCache = createTtlCache<string, ProofUnit[]>(60_000);

/** Drop both registries for a tenant. Called by every write in this file. */
export function invalidateCapabilityCache(tenantId: string): void {
  capabilityCache.delete(tenantId);
  proofCache.delete(tenantId);
}

export async function listCapabilities(
  tenantId: string,
  options: { status?: RegistryStatus } = {},
): Promise<Capability[]> {
  const cached = capabilityCache.get(tenantId);
  let all = cached;
  if (!all) {
    const rows = await getDb()
      .selectFrom('tenant_capabilities')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .orderBy('created_at', 'asc')
      .execute();
    all = rows.map(mapCapability);
    capabilityCache.set(tenantId, all);
  }

  // Filtered after the cache, not in SQL: the callers that want one status and
  // the caller that wants every row would otherwise need separate entries, and
  // the evidence pipeline reads both — reviewed rows to write from, drafts to
  // tell the seller which one to approve.
  return options.status ? all.filter((c) => c.status === options.status) : all;
}

export async function listProofUnits(
  tenantId: string,
  options: { status?: RegistryStatus } = {},
): Promise<ProofUnit[]> {
  const cached = proofCache.get(tenantId);
  let all = cached;
  if (!all) {
    const rows = await getDb()
      .selectFrom('proof_units')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .orderBy('created_at', 'asc')
      .execute();
    all = rows.map(mapProof);
    proofCache.set(tenantId, all);
  }

  return options.status ? all.filter((p) => p.status === options.status) : all;
}

// ── Writes ────────────────────────────────────────────────────────────────────

export type CapabilityInput = Partial<
  Pick<
    Capability,
    | 'name'
    | 'supportedUsers'
    | 'supportedSeniorities'
    | 'supportedWorkflows'
    | 'userAction'
    | 'systemAction'
    | 'output'
    | 'notSupported'
    | 'approvedPhrases'
    | 'requiresLeadTimeDays'
    | 'requiresProof'
  >
>;

/** camelCase input -> snake_case columns, skipping keys the caller omitted. */
function capabilityPatch(input: CapabilityInput): Updateable<TenantCapabilityTable> {
  const patch: Updateable<TenantCapabilityTable> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.supportedUsers !== undefined) patch.supported_users = input.supportedUsers;
  if (input.supportedSeniorities !== undefined) patch.supported_seniorities = input.supportedSeniorities;
  if (input.supportedWorkflows !== undefined) patch.supported_workflows = input.supportedWorkflows;
  if (input.userAction !== undefined) patch.user_action = input.userAction;
  if (input.systemAction !== undefined) patch.system_action = input.systemAction;
  if (input.output !== undefined) patch.output = input.output;
  if (input.notSupported !== undefined) patch.not_supported = input.notSupported;
  if (input.approvedPhrases !== undefined) patch.approved_phrases = input.approvedPhrases;
  if (input.requiresLeadTimeDays !== undefined) patch.requires_lead_time_days = input.requiresLeadTimeDays;
  if (input.requiresProof !== undefined) patch.requires_proof = input.requiresProof;
  return patch;
}

export async function createCapability(tenantId: string, input: CapabilityInput): Promise<Capability> {
  const row = await getDb()
    .insertInto('tenant_capabilities')
    .values({
      ...capabilityPatch(input),
      tenant_id: tenantId,
      name: input.name ?? 'Untitled capability',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  invalidateCapabilityCache(tenantId);
  return mapCapability(row);
}

/**
 * Update a capability's content.
 *
 * Editing sends it back to 'draft'. A reviewed capability is a claim someone
 * signed off on; silently keeping that approval after the wording changed would
 * let unreviewed text reach a buyer.
 */
export async function updateCapability(
  id: string,
  tenantId: string,
  input: CapabilityInput,
): Promise<Capability | null> {
  const row = await getDb()
    .updateTable('tenant_capabilities')
    .set({
      ...capabilityPatch(input),
      status: 'draft',
      reviewed_by: null,
      reviewed_at: null,
      updated_at: new Date(),
    })
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .returningAll()
    .executeTakeFirst();
  invalidateCapabilityCache(tenantId);
  return row ? mapCapability(row) : null;
}

export async function setCapabilityStatus(
  id: string,
  tenantId: string,
  status: RegistryStatus,
  reviewerId: string | null,
): Promise<Capability | null> {
  const row = await getDb()
    .updateTable('tenant_capabilities')
    .set({
      status,
      // Only a review records an approver; archiving is not an approval.
      reviewed_by: status === 'reviewed' ? reviewerId : null,
      reviewed_at: status === 'reviewed' ? new Date() : null,
      updated_at: new Date(),
    })
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .returningAll()
    .executeTakeFirst();
  invalidateCapabilityCache(tenantId);
  return row ? mapCapability(row) : null;
}

export async function deleteCapability(id: string, tenantId: string): Promise<void> {
  await getDb()
    .deleteFrom('tenant_capabilities')
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .execute();
  invalidateCapabilityCache(tenantId);
}

export type ProofInput = Partial<
  Pick<
    ProofUnit,
    | 'actor'
    | 'context'
    | 'productAction'
    | 'outcome'
    | 'metricValue'
    | 'metricComparator'
    | 'metricUnit'
    | 'sourceType'
    | 'sourceUrl'
    | 'verified'
    | 'allowedCapabilityIds'
    | 'comparableIndustries'
    | 'comparableCompanySizes'
    | 'prohibitedTransformations'
    | 'bestFit'
    | 'neverUseFor'
  >
>;

function proofPatch(input: ProofInput): Updateable<ProofUnitTable> {
  const patch: Updateable<ProofUnitTable> = {};
  if (input.actor !== undefined) patch.actor = input.actor;
  if (input.context !== undefined) patch.context = input.context;
  if (input.productAction !== undefined) patch.product_action = input.productAction;
  if (input.outcome !== undefined) patch.outcome = input.outcome;
  if (input.metricValue !== undefined) patch.metric_value = input.metricValue;
  if (input.metricComparator !== undefined) patch.metric_comparator = input.metricComparator;
  if (input.metricUnit !== undefined) patch.metric_unit = input.metricUnit;
  if (input.sourceType !== undefined) patch.source_type = input.sourceType;
  if (input.sourceUrl !== undefined) patch.source_url = input.sourceUrl;
  if (input.verified !== undefined) patch.verified = input.verified;
  if (input.allowedCapabilityIds !== undefined) patch.allowed_capability_ids = input.allowedCapabilityIds;
  if (input.comparableIndustries !== undefined) patch.comparable_industries = input.comparableIndustries;
  if (input.comparableCompanySizes !== undefined) {
    patch.comparable_company_sizes = input.comparableCompanySizes;
  }
  if (input.prohibitedTransformations !== undefined) {
    patch.prohibited_transformations = input.prohibitedTransformations;
  }
  if (input.bestFit !== undefined) patch.best_fit = input.bestFit;
  if (input.neverUseFor !== undefined) patch.never_use_for = input.neverUseFor;
  return patch;
}

export async function createProofUnit(tenantId: string, input: ProofInput): Promise<ProofUnit> {
  const row = await getDb()
    .insertInto('proof_units')
    .values({
      ...proofPatch(input),
      tenant_id: tenantId,
      actor: input.actor ?? '',
      product_action: input.productAction ?? '',
      outcome: input.outcome ?? '',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  invalidateCapabilityCache(tenantId);
  return mapProof(row);
}

/** Editing revokes review, for the same reason as capabilities. */
export async function updateProofUnit(
  id: string,
  tenantId: string,
  input: ProofInput,
): Promise<ProofUnit | null> {
  const row = await getDb()
    .updateTable('proof_units')
    .set({ ...proofPatch(input), status: 'draft', updated_at: new Date() })
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .returningAll()
    .executeTakeFirst();
  invalidateCapabilityCache(tenantId);
  return row ? mapProof(row) : null;
}

export async function setProofStatus(
  id: string,
  tenantId: string,
  status: RegistryStatus,
): Promise<ProofUnit | null> {
  const row = await getDb()
    .updateTable('proof_units')
    .set({ status, updated_at: new Date() })
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .returningAll()
    .executeTakeFirst();
  invalidateCapabilityCache(tenantId);
  return row ? mapProof(row) : null;
}

export async function deleteProofUnit(id: string, tenantId: string): Promise<void> {
  await getDb()
    .deleteFrom('proof_units')
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .execute();
  invalidateCapabilityCache(tenantId);
}

// ── Matching ──────────────────────────────────────────────────────────────────
//
// Moved to capability-selection.service. Re-exported here so every existing
// import keeps working and the two halves stay one public surface.

export {
  relates,
  filterByPrerequisites,
  selectCapability,
  selectProof,
  capabilityToLines,
  proofToLines,
} from './capability-selection.service.js';

export type {
  SelectionMode,
  SkippedCapability,
  CapabilitySelection,
  ProofSelection,
} from './capability-selection.service.js';
