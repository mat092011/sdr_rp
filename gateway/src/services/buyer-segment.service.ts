/**
 * Reviewed buyer knowledge: who the recipient is, and what goes wrong in their week.
 *
 * The capability registry states what the product does. Nothing stated what the
 * buyer's job is like, so the writer took it from a seniority ladder hardcoded
 * in the shared prompt — the same theory of a VP for every tenant — and from
 * `tenants.about` whenever no capability matched. This table replaces both.
 *
 * Selection is deterministic for the same reason capability selection is: a
 * recipient title resolves to (function, seniority) with `functionsOf()` and
 * `seniorityOf()` from the admission policy, so ownership is judged by one set
 * of rules rather than two that drift apart.
 *
 * The rule that makes this safe rather than a second marketing surface is
 * `provenance`. A tenant with no customers yet is writing hypotheses, and a
 * confident fabrication about someone's job is as damaging as a fabricated
 * metric. Only `observed` rows may be stated as fact; everything else is
 * rendered as a conditional the recipient can deny.
 */
import type { Selectable, Updateable } from 'kysely';
import { getDb } from '../lib/db.js';
import { createTtlCache } from '../lib/cache.js';
import type { BuyerSegmentTable, RegistryStatus } from '../types/db.js';
import { functionsOf, seniorityOf } from './admission.service.js';

/** Where a row's claim about the buyer came from. Governs how it may be stated. */
export type SegmentProvenance = 'observed' | 'operator_experience' | 'hypothesis';

export type SegmentExperience = 'new_in_seat' | 'established' | 'tenured' | 'any';

export interface BuyerSegment {
  id: string;
  tenantId: string;
  name: string;
  buyerFunction: string;
  seniority: string;
  experience: string;
  moment: string | null;
  consequence: string | null;
  ownedMetric: string | null;
  currentWorkaround: string | null;
  theirWords: string[];
  neverCallIt: string[];
  urgentWhen: string | null;
  notAFitWhen: string[];
  triggerSignalTypes: string[];
  capabilityIds: string[];
  provenance: string;
  evidenceNote: string | null;
  status: RegistryStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

/** Seniority bands, in the same order as the admission policy's ranks. */
const SENIORITY_BY_RANK: Record<number, string> = {
  5: 'c_level',
  4: 'vp',
  3: 'director',
  2: 'manager',
  1: 'ic',
};

export function seniorityBandOf(title: string): string {
  return SENIORITY_BY_RANK[seniorityOf(title)] ?? 'ic';
}

function mapSegment(row: Selectable<BuyerSegmentTable>): BuyerSegment {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    buyerFunction: row.buyer_function,
    seniority: row.seniority,
    experience: row.experience,
    moment: row.moment ?? null,
    consequence: row.consequence ?? null,
    ownedMetric: row.owned_metric ?? null,
    currentWorkaround: row.current_workaround ?? null,
    theirWords: row.their_words ?? [],
    neverCallIt: row.never_call_it ?? [],
    urgentWhen: row.urgent_when ?? null,
    notAFitWhen: row.not_a_fit_when ?? [],
    triggerSignalTypes: row.trigger_signal_types ?? [],
    capabilityIds: row.capability_ids ?? [],
    provenance: row.provenance,
    evidenceNote: row.evidence_note ?? null,
    status: row.status,
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at?.toISOString() ?? null,
  };
}

// ── Reads ─────────────────────────────────────────────────────────────────────

/**
 * Cached for the same reason the capability registry is: read on every
 * generation and every preflight, written by hand a few times a week through
 * the endpoints below. See capability.service for the full note.
 */
const segmentCache = createTtlCache<string, BuyerSegment[]>(60_000);

export function invalidateBuyerSegmentCache(tenantId: string): void {
  segmentCache.delete(tenantId);
}

export async function listBuyerSegments(
  tenantId: string,
  options: { status?: RegistryStatus } = {},
): Promise<BuyerSegment[]> {
  const cached = segmentCache.get(tenantId);
  let all = cached;
  if (!all) {
    const rows = await getDb()
      .selectFrom('buyer_segments')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .orderBy('created_at', 'asc')
      .execute();
    all = rows.map(mapSegment);
    segmentCache.set(tenantId, all);
  }

  return options.status ? all.filter((s) => s.status === options.status) : all;
}

// ── Writes ────────────────────────────────────────────────────────────────────

export type BuyerSegmentInput = Partial<Omit<BuyerSegment, 'id' | 'tenantId' | 'status' | 'reviewedBy' | 'reviewedAt'>>;

/** camelCase input -> snake_case columns, skipping keys the caller omitted. */
function segmentPatch(input: BuyerSegmentInput): Updateable<BuyerSegmentTable> {
  const patch: Updateable<BuyerSegmentTable> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.buyerFunction !== undefined) patch.buyer_function = input.buyerFunction;
  if (input.seniority !== undefined) patch.seniority = input.seniority;
  if (input.experience !== undefined) patch.experience = input.experience;
  if (input.moment !== undefined) patch.moment = input.moment;
  if (input.consequence !== undefined) patch.consequence = input.consequence;
  if (input.ownedMetric !== undefined) patch.owned_metric = input.ownedMetric;
  if (input.currentWorkaround !== undefined) patch.current_workaround = input.currentWorkaround;
  if (input.theirWords !== undefined) patch.their_words = input.theirWords;
  if (input.neverCallIt !== undefined) patch.never_call_it = input.neverCallIt;
  if (input.urgentWhen !== undefined) patch.urgent_when = input.urgentWhen;
  if (input.notAFitWhen !== undefined) patch.not_a_fit_when = input.notAFitWhen;
  if (input.triggerSignalTypes !== undefined) patch.trigger_signal_types = input.triggerSignalTypes;
  if (input.capabilityIds !== undefined) patch.capability_ids = input.capabilityIds;
  if (input.provenance !== undefined) patch.provenance = input.provenance;
  if (input.evidenceNote !== undefined) patch.evidence_note = input.evidenceNote;
  return patch;
}

export async function createBuyerSegment(tenantId: string, input: BuyerSegmentInput): Promise<BuyerSegment> {
  const row = await getDb()
    .insertInto('buyer_segments')
    .values({
      ...segmentPatch(input),
      tenant_id: tenantId,
      name: input.name ?? 'Untitled segment',
      buyer_function: input.buyerFunction ?? 'sales',
      seniority: input.seniority ?? 'manager',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  invalidateBuyerSegmentCache(tenantId);
  return mapSegment(row);
}

/** Editing sends a row back to draft, for the same reason capabilities do. */
export async function updateBuyerSegment(
  id: string,
  tenantId: string,
  input: BuyerSegmentInput,
): Promise<BuyerSegment | null> {
  const row = await getDb()
    .updateTable('buyer_segments')
    .set({ ...segmentPatch(input), status: 'draft', reviewed_by: null, reviewed_at: null, updated_at: new Date() })
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .returningAll()
    .executeTakeFirst();
  invalidateBuyerSegmentCache(tenantId);
  return row ? mapSegment(row) : null;
}

export async function setBuyerSegmentStatus(
  id: string,
  tenantId: string,
  status: RegistryStatus,
  reviewerId: string | null,
): Promise<BuyerSegment | null> {
  const row = await getDb()
    .updateTable('buyer_segments')
    .set({
      status,
      reviewed_by: status === 'reviewed' ? reviewerId : null,
      reviewed_at: status === 'reviewed' ? new Date() : null,
      updated_at: new Date(),
    })
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .returningAll()
    .executeTakeFirst();
  invalidateBuyerSegmentCache(tenantId);
  return row ? mapSegment(row) : null;
}

export async function deleteBuyerSegment(id: string, tenantId: string): Promise<void> {
  await getDb().deleteFrom('buyer_segments').where('id', '=', id).where('tenant_id', '=', tenantId).execute();
  invalidateBuyerSegmentCache(tenantId);
}

// ── Matching (pure) ───────────────────────────────────────────────────────────

export interface SegmentSelection {
  segment: BuyerSegment | null;
  /**
   * 'exact'    — function and seniority band both matched.
   * 'adjacent' — function matched, seniority band did not.
   * 'none'     — reviewed segments exist, none covers this recipient.
   */
  fit: 'exact' | 'adjacent' | 'none';
  /** False when the tenant has no reviewed segments, so fit means nothing. */
  evaluated: boolean;
}

/**
 * Choose the segment that describes this recipient.
 *
 * Function first, then seniority band: a Sales VP and a Sales Manager share a
 * world in a way a Sales VP and a Finance VP do not, so a same-function row at
 * the wrong altitude is a better description than a same-altitude row from
 * another department. Returning 'none' rather than the closest row is
 * deliberate — asserting a Head of Finance's Thursday morning from a sales
 * segment is exactly the confident fabrication this table exists to prevent.
 *
 * Absent data never blocks: an empty registry reports `evaluated: false` and the
 * caller carries on without buyer lines, as it did before this existed.
 */
export function selectSegment(
  segments: BuyerSegment[],
  recipientTitle: string | undefined,
  signalTypes: string[] = [],
): SegmentSelection {
  const reviewed = segments.filter((s) => s.status === 'reviewed');
  if (reviewed.length === 0) return { segment: null, fit: 'none', evaluated: false };
  if (!recipientTitle?.trim()) return { segment: null, fit: 'none', evaluated: true };

  const fns = functionsOf(recipientTitle);
  const band = seniorityBandOf(recipientTitle);
  if (fns.length === 0) return { segment: null, fit: 'none', evaluated: true };

  const sameFunction = reviewed.filter((s) => fns.includes(s.buyerFunction));
  if (sameFunction.length === 0) return { segment: null, fit: 'none', evaluated: true };

  // A signal type the segment names as a trigger breaks ties: two rows can
  // describe the same role, and the one this event makes acute is the better fit.
  const preferTriggered = (rows: BuyerSegment[]) =>
    rows.find((s) => s.triggerSignalTypes.some((t) => signalTypes.includes(t))) ?? rows[0] ?? null;

  const exact = sameFunction.filter((s) => s.seniority === band);
  if (exact.length > 0) return { segment: preferTriggered(exact), fit: 'exact', evaluated: true };

  return { segment: preferTriggered(sameFunction), fit: 'adjacent', evaluated: true };
}

/**
 * Prompt lines for the selected segment.
 *
 * `provenance` decides the grammar. An `observed` moment is something the seller
 * has actually seen and may be stated; anything else is a belief about a
 * stranger's job, and is handed to the model as a question the recipient can
 * answer "no" to. That distinction is the whole safety property — without it
 * this table is `tenants.about` with more columns.
 */
export function segmentToLines(segment: BuyerSegment, fit: 'exact' | 'adjacent'): string[] {
  const observed = segment.provenance === 'observed';
  const lines = [`Buyer segment: ${segment.name} (${segment.buyerFunction}, ${segment.seniority})`];

  if (segment.moment) {
    lines.push(
      observed
        ? `What goes wrong in their week (observed in real accounts — you may state this): ${segment.moment}`
        : `What may go wrong in their week (NOT confirmed for this buyer — raise it as a question or a conditional they can deny, never as a fact about them): ${segment.moment}`,
    );
  }
  if (segment.consequence) {
    lines.push(
      observed
        ? `What it costs them: ${segment.consequence}`
        : `What it may cost them, if the above is true: ${segment.consequence}`,
    );
  }
  if (segment.ownedMetric) lines.push(`What this role is measured on: ${segment.ownedMetric}`);
  if (segment.currentWorkaround) {
    lines.push(
      `How they most likely cope today: ${segment.currentWorkaround}. Do not write as if no solution exists, and do not disparage it.`,
    );
  }
  if (segment.urgentWhen) {
    lines.push(
      `This tends to matter most when: ${segment.urgentWhen}. Use for timing only when the supplied evidence shows they are in that situation — never assert they are.`,
    );
  }
  if (segment.theirWords.length) {
    lines.push(`Words this buyer uses for it: ${segment.theirWords.join('; ')}`);
  }
  if (segment.neverCallIt.length) {
    lines.push(`NEVER call it any of these — it marks the sender as an outsider: ${segment.neverCallIt.join('; ')}`);
  }
  if (segment.notAFitWhen.length) {
    lines.push(
      `This problem does NOT apply when: ${segment.notAFitWhen.join('; ')}. If the supplied evidence suggests any of these, drop the problem rather than forcing it.`,
    );
  }
  if (fit === 'adjacent') {
    lines.push(
      'This segment describes the right function at a different level of seniority. Use it for background, and do not claim their day looks exactly like this.',
    );
  }
  return lines;
}
