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

// ── Matching (pure) ───────────────────────────────────────────────────────────

/** Loose comparison so "New-Rep Ramp" and "new rep ramp" are the same workflow. */
function canon(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Words that carry no distinguishing meaning in a workflow or job title. Left in,
 * they let "the team" match "the process" on a shared token.
 */
const STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'for', 'and', 'or', 'to', 'in', 'on', 'at', 'by', 'with',
  'team', 'teams', 'process', 'processes', 'work', 'management', 'operations',
]);

/**
 * Crude singularisation: "managers" and "manager" are the same role.
 *
 * The `es` rule only fires after a sibilant. Applying it blindly turned
 * "process" into "proc", which escaped the stopword list and let two
 * filler-only phrases match on a fragment.
 */
function stem(token: string): string {
  if (token.length > 4 && token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && /(?:ss|x|z|ch|sh)es$/.test(token)) return token.slice(0, -2);
  if (token.length > 2 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

/**
 * Token sets, memoised by input string.
 *
 * `relates()` is called across the cross-product of candidate workflows and
 * capability rows, so the same handful of labels are canonicalised and stemmed
 * repeatedly within a single request. The label set per tenant is small and
 * changes only when someone edits a registry row, so this is bounded in
 * practice by how many distinct strings a tenant has typed.
 */
const tokenCache = new Map<string, Set<string>>();

function tokens(value: string): Set<string> {
  const hit = tokenCache.get(value);
  if (hit) return hit;

  const out = new Set<string>();
  for (const raw of canon(value).split(' ')) {
    if (!raw || STOPWORDS.has(raw)) continue;
    const stemmed = stem(raw);
    if (!STOPWORDS.has(stemmed)) out.add(stemmed);
  }
  tokenCache.set(value, out);
  return out;
}

/**
 * Do two free-text labels describe the same thing?
 *
 * This used to be exact equality after canonicalisation, and that is why
 * capability selection failed in every measured run since it shipped. The two
 * sides are written by parties who never see each other's wording: a tenant
 * admin types `supported_workflows` and `supported_users`, while a research
 * model invents `candidateWorkflows` and a seller types a job title. Requiring
 * them to land on the same string made a match a coincidence —
 * "SDR Manager" missed "SDR/BDR managers", and "rep ramp" missed "new rep ramp".
 *
 * Containment is the useful relation: a broader label covers a narrower one.
 * Partial overlap needs to be substantial, because one shared word is how a
 * matcher starts finding things that are merely adjacent.
 */
export function relates(left: string, right: string): boolean {
  if (canon(left) === canon(right)) return true;

  const a = tokens(left);
  const b = tokens(right);
  if (a.size === 0 || b.size === 0) return false;

  const shared = [...a].filter((t) => b.has(t)).length;
  if (shared === 0) return false;

  // One label contains the other: "sdr manager" within "sdr bdr manager".
  if (shared === Math.min(a.size, b.size)) return true;

  // Otherwise most of the smaller label has to be present, not just a word of it.
  return shared / Math.min(a.size, b.size) >= 0.6;
}

function overlaps(a: string[], b: string[]): boolean {
  return a.some((left) => b.some((right) => relates(left, right)));
}

/** How the capability was arrived at, so the UI can stop contradicting the writer. */
export type SelectionMode =
  | 'signal_workflow'
  | 'segment_link'
  | 'single_reviewed'
  | 'title_match'
  | 'none';

/** Why a capability was left out of the candidate set, so the seller can act on it. */
export interface SkippedCapability {
  name: string;
  reason: 'lead_time' | 'needs_proof';
  /** Days remaining before the event, when that is what ruled it out. */
  daysUntilEvent?: number;
  requiredDays?: number;
}

/**
 * Drop capabilities whose prerequisites the evidence does not meet.
 *
 * This is selection, not gating: an ineligible capability leaves the candidate
 * set so a different one is chosen, and the seller is told which and why. If
 * every capability is ineligible the set is returned untouched — refusing to
 * write because a prerequisite failed would trade a weaker email for no email,
 * and the person who knows the account should make that call.
 */
export function filterByPrerequisites(
  capabilities: Capability[],
  context: { eventDate?: string; hasProof: boolean; now: Date },
): { eligible: Capability[]; skipped: SkippedCapability[] } {
  const skipped: SkippedCapability[] = [];
  const eligible = capabilities.filter((c) => {
    if (c.requiresProof && !context.hasProof) {
      skipped.push({ name: c.name, reason: 'needs_proof' });
      return false;
    }
    if (c.requiresLeadTimeDays !== null && context.eventDate) {
      const event = new Date(`${context.eventDate}T00:00:00Z`);
      if (!Number.isNaN(event.getTime())) {
        const days = Math.floor((event.getTime() - context.now.getTime()) / 86_400_000);
        if (days < c.requiresLeadTimeDays) {
          skipped.push({
            name: c.name,
            reason: 'lead_time',
            daysUntilEvent: days,
            requiredDays: c.requiresLeadTimeDays,
          });
          return false;
        }
      }
    }
    return true;
  });

  // Everything ruled out means the prerequisites describe a situation this
  // tenant cannot serve at all. Report it, but hand the full set back.
  return eligible.length > 0 ? { eligible, skipped } : { eligible: capabilities, skipped };
}

export interface CapabilitySelection {
  capability: Capability | null;
  fit: CapabilityFit;
  /** Which rule produced this answer. */
  mode: SelectionMode;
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
  /**
   * Capabilities the matched buyer segment explicitly names. An editor ticked
   * these boxes, so they are stronger evidence than any string comparison — and
   * routing them through the workflow matcher, as this used to, threw that away
   * whenever the linked capability had no `supported_workflows`.
   */
  linkedCapabilityIds: string[] = [],
): CapabilitySelection {
  const reviewed = capabilities.filter((c) => c.status === 'reviewed');
  // Registry not populated: report it as unevaluated rather than as a mismatch.
  if (reviewed.length === 0) {
    return { capability: null, fit: 'none', mode: 'none', uncoveredWorkflows: signalWorkflows, evaluated: false };
  }

  const linked = reviewed.filter((c) => linkedCapabilityIds.includes(c.id));

  if (signalWorkflows.length === 0) {
    // An explicit link beats every heuristic below it.
    if (linked.length > 0) {
      const titleMatch = recipientTitle
        ? linked.find((c) => c.supportedUsers.length === 0 || overlaps(c.supportedUsers, [recipientTitle]))
        : undefined;
      return {
        capability: titleMatch ?? linked[0] ?? null,
        fit: linked.length === 1 ? 'exact' : 'adjacent',
        mode: 'segment_link',
        uncoveredWorkflows: [],
        evaluated: true,
      };
    }
    // One reviewed capability is unambiguous — it is the only thing the tenant
    // says it does, so naming it is not a guess.
    if (reviewed.length === 1) {
      return { capability: reviewed[0] ?? null, fit: 'adjacent', mode: 'single_reviewed', uncoveredWorkflows: [], evaluated: true };
    }
    // Otherwise the recipient's title is the only other typed evidence there is.
    const byTitle = recipientTitle
      ? reviewed.filter((c) => overlaps(c.supportedUsers, [recipientTitle]))
      : [];
    if (byTitle.length === 1) {
      return { capability: byTitle[0] ?? null, fit: 'adjacent', mode: 'title_match', uncoveredWorkflows: [], evaluated: true };
    }
    // Ambiguous. Returning the first reviewed row was arbitrary, and being
    // arbitrary with confidence is what put an unrelated product in front of the
    // buyer: whichever capability happened to be created first was pitched for
    // every unmatched signal. Naming none is honest, and the caller falls back
    // to general company context rather than refusing to write.
    return { capability: null, fit: 'adjacent', mode: 'none', uncoveredWorkflows: [], evaluated: true };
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
      mode: 'signal_workflow',
      uncoveredWorkflows: [],
      evaluated: true,
    };
  }

  // A workflow was named and nothing covers it. An explicit segment link is
  // still better evidence than refusing outright — the seller told us this
  // capability serves this buyer, the signal simply pointed elsewhere.
  if (linked.length > 0) {
    return {
      capability: linked[0] ?? null,
      fit: 'adjacent',
      mode: 'segment_link',
      uncoveredWorkflows: signalWorkflows,
      evaluated: true,
    };
  }

  // Nothing covers it and nothing was linked. Explicitly refuse rather than
  // substituting a capability the buyer did not ask about.
  return { capability: null, fit: 'none', mode: 'none', uncoveredWorkflows: signalWorkflows, evaluated: true };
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
  // Absence, not weakness: an empty library and an un-scoped request have no
  // proof to grade, so they must not be reported as proof that graded badly.
  if (reviewed.length === 0) return { proof: null, fit: 'none', reason: 'no_reviewed_proof' };
  if (!capabilityId) return { proof: null, fit: 'none', reason: 'no_capability_selected' };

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

/** Stored comparators rendered as the words the writer must keep. */
const COMPARATOR_WORD: Record<string, string> = {
  approximately: 'approximately',
  almost: 'almost',
  at_least: 'at least',
  up_to: 'up to',
  more_than: 'more than',
};

/** Prompt lines for an admitted proof unit, preserving every atomic part. */
export function proofToLines(proof: ProofUnit, fit: ProofFit): string[] {
  const hedge = proof.metricComparator ? `${COMPARATOR_WORD[proof.metricComparator] ?? proof.metricComparator} ` : '';
  const metric =
    proof.metricValue !== null
      ? ` ${hedge}${proof.metricValue}${proof.metricUnit ? ` ${proof.metricUnit}` : ''}`
      : '';
  const lines = [
    `Proof you may cite: ${proof.actor}${proof.context ? ` (${proof.context})` : ''} — ${proof.productAction} → ${proof.outcome}${metric}`,
    'State the proof exactly as written. Do not change the actor, the action, the outcome, the number or its unit.',
    ...(proof.metricComparator
      ? ['The qualifier on that number is part of the claim. Never drop it and never round it away — the source did not report an exact figure.']
      : []),
  ];
  if (fit === 'adjacent') {
    lines.push(
      'This proof is only partly comparable to this prospect. Use it as credibility, and do not promise the same result.',
    );
  }
  if (proof.bestFit) lines.push(`This proof applies when: ${proof.bestFit}`);
  if (proof.prohibitedTransformations.length) {
    lines.push(
      `Never restate this proof as any of the following: ${proof.prohibitedTransformations.join('; ')}`,
    );
  }
  return lines;
}
