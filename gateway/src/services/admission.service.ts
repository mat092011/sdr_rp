/**
 * Evidence admission — decides whether the available evidence can support a
 * useful email for a specific recipient, before any copy is requested.
 *
 * The product previously had no such step: every input produced an email, so
 * weak, stale, or wrong-recipient evidence was silently converted into generic
 * copy. Suppressing that is a successful outcome, not a failure.
 *
 * Deliberately deterministic — no model call. Once Research emits typed fields
 * (candidateOwners, candidateWorkflows, directness, doesNotProve), the decisions
 * below are lookups and comparisons rather than judgement calls, so they can be
 * unit-tested instead of sampled across runs.
 *
 * Capability fit is NOT evaluated here. It needs the reviewed capability
 * registry, which does not exist yet; `capability_mismatch` is therefore absent
 * from the statuses below and must be added when that lands.
 *
 * GUIDING RULE: never block on data that is merely absent. Signals from runs
 * predating the typed fields carry no owners or dates, and must keep working
 * exactly as before. Downgrade only on positive evidence of a problem.
 */

/** How well the recipient's role lines up with who would own the implied problem. */
export type OwnerFit = 'owner' | 'adjacent' | 'mismatch' | 'unknown';

export type Sendability =
  /** Evidence supports a grounded, timely email. */
  | 'send'
  /** Signal establishes timing but not a problem — no why-now claim allowed. */
  | 'send_timing_only'
  /** No usable signal, but the role plausibly owns relevant work. */
  | 'role_level_only'
  /** Event is stale or unverified; refresh before using it. */
  | 'needs_research'
  /** Recipient does not plausibly own what the signal implies. */
  | 'wrong_owner'
  /** No reviewed capability supports the work the signal points at. */
  | 'capability_mismatch'
  /** Nothing usable. */
  | 'insufficient_evidence';

export type EvidenceLevel = 'high' | 'medium' | 'low' | 'none';

export type RemediationType =
  | 'choose_signal'
  | 'add_recipient_title'
  | 'choose_recipient'
  | 'refresh_research'
  | 'add_proof'
  | 'role_level_email'
  | 'add_capability'
  | 'review_capabilities';

export interface AdmissionDecision {
  status: Sendability;
  evidenceLevel: EvidenceLevel;
  ownerFit: OwnerFit;
  /** True when the status should stop generation (only enforced behind a flag). */
  blocking: boolean;
  /** Machine-readable reason code; the UI supplies the wording. */
  reasonCode: string;
  missingContext: string[];
  remediation: RemediationType[];
}

/**
 * The subset of a resolved signal admission needs. All fields may be absent.
 *
 * `directness` and `strength` are plain strings, not unions: they come from a
 * JSONB column, so the value is whatever was persisted. The policy compares
 * against known literals, which means an unexpected value simply fails to match
 * and falls through to the safer branch rather than being trusted or crashing.
 */
export interface AdmissionSignal {
  summary?: string;
  eventDate?: string;
  verified?: boolean;
  directness?: string;
  strength?: string;
  candidateOwners?: string[];
  candidateWorkflows?: string[];
}

export interface AdmissionInput {
  recipientTitle?: string;
  /** Resolved typed signal, or null when none was referenced. */
  signal: AdmissionSignal | null;
  /** True when the user typed signal text we cannot verify. */
  hasManualSignal: boolean;
  hasProof: boolean;
  /**
   * Capability fit from the registry, when it has been consulted.
   *
   * Undefined means "not evaluated" — a tenant with no reviewed capabilities
   * yet, or a caller that skipped the lookup. That must behave exactly as it
   * did before the registry existed, so it is never treated as a mismatch.
   */
  capabilityFit?: 'exact' | 'adjacent' | 'none';
  /** Injected so the caller controls the clock and tests stay deterministic. */
  now: Date;
}

/** An event older than this is treated as no longer establishing timing. */
export const STALE_AFTER_DAYS = 180;

// ── Title analysis ────────────────────────────────────────────────────────────
// A title is reduced to (function, seniority). Ownership is then a comparison
// within a function rather than string equality, so "VP Sales" is recognised as
// owning what "Sales Manager" owns.

const FUNCTION_KEYWORDS: Record<string, string[]> = {
  sales: ['sales', 'account executive', 'ae', 'sdr', 'bdr', 'revenue', 'cro', 'quota'],
  enablement: ['enablement', 'onboarding', 'training', 'readiness', 'coaching'],
  revops: ['revops', 'revenue operations', 'sales operations', 'salesops', 'gtm operations'],
  marketing: ['marketing', 'demand gen', 'growth', 'cmo', 'brand'],
  success: ['customer success', 'account management', 'csm', 'retention', 'renewals'],
  engineering: ['engineer', 'engineering', 'developer', 'cto', 'devops', 'platform'],
  product: ['product', 'cpo', 'design'],
  finance: ['finance', 'cfo', 'controller', 'accounting', 'procurement'],
  people: ['people', 'hr', 'talent', 'recruiting', 'chro'],
  security: ['security', 'ciso', 'compliance', 'risk'],
  it: ['it', 'information technology', 'helpdesk', 'sysadmin', 'cio'],
};

/**
 * Match a marker against a normalized (space-padded) title.
 *
 * Single-word markers must match on word boundaries. Naive substring matching
 * silently corrupts seniority: "cto" appears inside "director", so
 * "Director of Sales" would otherwise rank as C-suite. Multi-word markers
 * ("head of", "demand gen") are matched as-is.
 */
function containsMarker(paddedTitle: string, marker: string): boolean {
  const m = marker.trim();
  if (!m) return false;
  return m.includes(' ') ? paddedTitle.includes(m) : paddedTitle.includes(` ${m} `);
}

/** Higher number = more senior. Used to judge how far apart two roles sit. */
const SENIORITY_RANK: Array<[number, string[]]> = [
  [5, ['chief', 'ceo', 'cro', 'cto', 'cfo', 'cmo', 'cpo', 'ciso', 'cio', 'chro', 'founder', 'owner', 'president', 'partner']],
  [4, ['svp', 'evp', 'vp', 'vice president']],
  [3, ['director', 'head of', 'head,']],
  [2, ['manager', 'lead', 'supervisor', 'principal']],
  [1, []], // individual contributor — the default
];

function normalize(title: string): string {
  return ` ${title.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
}

export function functionsOf(title: string): string[] {
  const hay = normalize(title);
  const found: string[] = [];
  for (const [fn, keywords] of Object.entries(FUNCTION_KEYWORDS)) {
    if (keywords.some((k) => containsMarker(hay, k))) found.push(fn);
  }
  return found;
}

export function seniorityOf(title: string): number {
  const hay = normalize(title);
  for (const [rank, markers] of SENIORITY_RANK) {
    if (markers.some((m) => containsMarker(hay, m))) return rank;
  }
  return 1;
}

/**
 * Compare the recipient against the roles Research named as plausible owners.
 *
 * Returns 'unknown' — never 'mismatch' — when either side gives us nothing to
 * compare. An absent owner list is missing data, not evidence of a bad fit.
 *
 * Seniority does NOT confer cross-functional ownership. An earlier version
 * treated any C-level recipient as adjacent to every function, which made
 * `wrong_owner` unreachable for exactly the recipients it most needs to protect
 * — a CFO would have been considered a fit for a sales-ramp signal. If a signal
 * genuinely reaches another function, Research should name that role in
 * candidateOwners; that is the explicit-ownership path.
 */
export function matchOwner(recipientTitle: string | undefined, candidateOwners: string[] = []): OwnerFit {
  if (!recipientTitle?.trim() || candidateOwners.length === 0) return 'unknown';

  const recipientFns = functionsOf(recipientTitle);
  const recipientRank = seniorityOf(recipientTitle);
  if (recipientFns.length === 0) return 'unknown';

  let best: OwnerFit = 'mismatch';
  for (const owner of candidateOwners) {
    const ownerFns = functionsOf(owner);
    if (ownerFns.length === 0) continue;

    const sharesFunction = ownerFns.some((f) => recipientFns.includes(f));
    if (sharesFunction) {
      // Same function: close in seniority means they own it directly; far apart
      // (e.g. a CRO vs a front-line manager's process) is adjacent ownership.
      return Math.abs(recipientRank - seniorityOf(owner)) <= 1 ? 'owner' : 'adjacent';
    }
  }
  // Nothing comparable on either side means we learned nothing.
  return candidateOwners.every((o) => functionsOf(o).length === 0) ? 'unknown' : best;
}

function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

export function isStale(eventDate: string | undefined, now: Date): boolean {
  if (!eventDate) return false; // no date is missing data, not staleness
  const parsed = new Date(`${eventDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return daysBetween(parsed, now) > STALE_AFTER_DAYS;
}

// ── Policy ────────────────────────────────────────────────────────────────────

/**
 * Apply the sendability policy. Ordered most-blocking first so the returned
 * reason is the one the seller most needs to act on.
 */
export function evaluateAdmission(input: AdmissionInput): AdmissionDecision {
  const { signal, recipientTitle, hasManualSignal, hasProof, capabilityFit, now } = input;
  const missingContext: string[] = [];
  if (!recipientTitle?.trim()) missingContext.push('recipient_title');
  if (capabilityFit === 'none') missingContext.push('supported_capability');

  // ── No researched signal ──
  if (!signal) {
    // Hand-typed signal text: unverifiable, so it can carry timing at most.
    if (hasManualSignal) {
      return {
        status: 'send_timing_only',
        evidenceLevel: 'low',
        ownerFit: 'unknown',
        blocking: false,
        reasonCode: 'manual_signal_unverified',
        missingContext,
        remediation: ['choose_signal'],
      };
    }
    // Nothing at all. A known role can still support a modest role-level email;
    // without even that there is nothing to ground anything on.
    if (recipientTitle?.trim()) {
      return {
        status: 'role_level_only',
        evidenceLevel: 'low',
        ownerFit: 'unknown',
        blocking: false,
        reasonCode: 'no_signal_role_level',
        missingContext,
        remediation: ['choose_signal', hasProof ? 'role_level_email' : 'add_proof'],
      };
    }
    return {
      status: 'insufficient_evidence',
      evidenceLevel: 'none',
      ownerFit: 'unknown',
      blocking: true,
      reasonCode: 'no_signal_no_title',
      missingContext,
      remediation: ['add_recipient_title', 'choose_signal'],
    };
  }

  const ownerFit = matchOwner(recipientTitle, signal.candidateOwners);

  // ── Nothing in the product serves this work ──
  // Checked before owner fit on purpose: if no reviewed capability covers the
  // workflow, changing the recipient cannot help, and suggesting that first
  // sends the seller down a dead end.
  if (capabilityFit === 'none') {
    return {
      status: 'capability_mismatch',
      evidenceLevel: 'low',
      ownerFit,
      blocking: true,
      reasonCode: 'no_capability_for_workflow',
      missingContext,
      remediation: ['choose_signal', 'add_capability'],
    };
  }

  // ── Wrong recipient ──
  // Only when Research named owners AND the recipient's function is unrelated.
  if (ownerFit === 'mismatch') {
    return {
      status: 'wrong_owner',
      evidenceLevel: 'low',
      ownerFit,
      blocking: true,
      reasonCode: 'recipient_does_not_own_workflow',
      missingContext,
      remediation: ['choose_recipient', 'choose_signal', 'role_level_email'],
    };
  }

  // ── Stale event ──
  if (isStale(signal.eventDate, now)) {
    return {
      status: 'needs_research',
      evidenceLevel: 'low',
      ownerFit,
      blocking: true,
      reasonCode: 'signal_stale',
      missingContext,
      remediation: ['refresh_research', 'choose_signal'],
    };
  }

  // ── Unverified event ──
  // Explicitly false, not merely absent: older runs have no flag at all.
  if (signal.verified === false) {
    return {
      status: 'needs_research',
      evidenceLevel: 'low',
      ownerFit,
      blocking: true,
      reasonCode: 'signal_unverified',
      missingContext,
      remediation: ['refresh_research', 'choose_signal'],
    };
  }

  // ── Company-wide news with no line to this role ──
  if (signal.directness === 'generic') {
    return {
      status: 'send_timing_only',
      evidenceLevel: 'low',
      ownerFit,
      blocking: false,
      reasonCode: 'signal_generic',
      missingContext,
      remediation: ['choose_signal'],
    };
  }

  // ── Sendable ──
  // High only when the signal is direct, role-owned, and backed by proof;
  // everything else is a grounded but more modest case.
  const high = signal.directness === 'direct' && ownerFit === 'owner' && hasProof;
  return {
    status: 'send',
    evidenceLevel: high ? 'high' : 'medium',
    ownerFit,
    blocking: false,
    reasonCode: hasProof ? 'grounded' : 'grounded_without_proof',
    missingContext,
    remediation: hasProof ? [] : ['add_proof'],
  };
}

/** Sequence length the evidence can carry, per spec §7.7's novelty budget. */
export function allowedSequenceLength(decision: AdmissionDecision): number {
  switch (decision.status) {
    case 'send':
      return decision.evidenceLevel === 'high' ? 5 : 3;
    case 'send_timing_only':
      return 2;
    case 'role_level_only':
      return 1;
    default:
      return 0;
  }
}
