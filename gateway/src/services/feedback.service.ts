/**
 * Records what the seller did with generated copy.
 *
 * This is the only measurement in the pipeline that reflects a human judgement
 * about usefulness. Buyer-agent scores and validator pass rates are pre-
 * production filters; a seller rewriting 80% of an email before sending it is
 * evidence the copy was not good, however cleanly it passed everything else.
 *
 * Which is why `editRatio` is computed rather than just recording "edited":
 * "accepted as written" and "accepted after a full rewrite" are otherwise the
 * same event, and they mean opposite things.
 */
import { getDb } from '../lib/db.js';
import { logger } from '../lib/logger.js';
import type { FeedbackAction as DbFeedbackAction } from '../types/db.js';

/** Includes `alternative_selected`: an alternative was preferred over the primary. */
export type FeedbackAction = DbFeedbackAction;

export interface FeedbackInput {
  tenantId: string;
  userId: string;
  feature: 'generate' | 'sequences';
  action: FeedbackAction;
  campaignId?: string | null;
  researchRunId?: string | null;
  signalId?: string | null;
  capabilityId?: string | null;
  proofId?: string | null;
  framework?: string | null;
  admissionStatus?: string | null;
  evidenceLevel?: string | null;
  editRatio?: number | null;
  reason?: string | null;
  /** The persisted brief this output came from, when one was recorded. */
  messageBriefId?: string | null;
  /** Which alternative was chosen; 1-based, null/0 for the primary. */
  variantIndex?: number | null;
  /** The stored copy this event is about. */
  generatedEmailId?: string | null;
  /** A superadmin's rewrite, flattened. The row keeps the structured version. */
  correctedText?: string | null;
}

/**
 * Levenshtein distance with a rolling two-row buffer.
 *
 * Capped because this runs on a request path and the input is arbitrary user
 * text: an unbounded O(n·m) over two long sequences is a trivial way to stall
 * the event loop.
 */
const MAX_DIFF_CHARS = 4000;

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1).fill(0);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        (curr[j - 1] ?? 0) + 1,
        (prev[j] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length] ?? 0;
}

/**
 * How much of the original was changed, 0 (identical) to 1 (fully rewritten).
 *
 * Normalising by the longer string keeps deletions and additions comparable —
 * cutting an email in half and doubling it should both read as substantial.
 */
export function editRatio(original: string, edited: string): number {
  const a = (original ?? '').slice(0, MAX_DIFF_CHARS);
  const b = (edited ?? '').slice(0, MAX_DIFF_CHARS);
  if (!a && !b) return 0;
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 0;
  return Math.min(1, levenshtein(a, b) / longest);
}

/**
 * Persist one feedback event.
 *
 * Never throws: losing a telemetry row must not fail the user's action. Mirrors
 * usageService.track()'s contract for the same reason.
 */
export async function recordFeedback(input: FeedbackInput): Promise<void> {
  try {
    await getDb()
      .insertInto('generation_feedback')
      .values({
        tenant_id: input.tenantId,
        user_id: input.userId,
        campaign_id: input.campaignId ?? null,
        research_run_id: input.researchRunId ?? null,
        signal_id: input.signalId ?? null,
        capability_id: input.capabilityId ?? null,
        proof_id: input.proofId ?? null,
        feature: input.feature,
        framework: input.framework ?? null,
        admission_status: input.admissionStatus ?? null,
        evidence_level: input.evidenceLevel ?? null,
        action: input.action,
        edit_ratio: input.editRatio ?? null,
        reason: input.reason ?? null,
        message_brief_id: input.messageBriefId ?? null,
        variant_index: input.variantIndex ?? null,
        generated_email_id: input.generatedEmailId ?? null,
        corrected_text: input.correctedText ?? null,
      })
      .execute();
  } catch (err) {
    // Kysely throws instead of returning { error }, so this catch is the only
    // failure path — and it must stay swallowed, as the doc comment says.
    logger.error({ err, action: input.action }, 'failed to record generation feedback');
  }
}

export interface FeedbackRow {
  action?: string | null;
  edit_ratio?: number | string | null;
  admission_status?: string | null;
  evidence_level?: string | null;
}

export interface FeedbackSummary {
  total: number;
  byAction: Record<string, number>;
  /** Kept as-written / total decided. The headline number sellers vote with. */
  acceptedUnchanged: number;
  /** Mean edit_ratio across edited rows only; null when nothing was edited. */
  meanEditRatio: number | null;
  /** action counts keyed by the evidence level that produced them. */
  byEvidenceLevel: Record<string, Record<string, number>>;
  /**
   * Acceptance among outputs the admission policy would have blocked. High
   * numbers here mean the policy is suppressing copy sellers actually wanted.
   */
  keptDespiteBlockingStatus: number;
}

const BLOCKING_STATUSES = new Set([
  'wrong_owner',
  'capability_mismatch',
  'needs_research',
  'insufficient_evidence',
]);

/** Pure aggregation so it can be tested without a database. */
export function summarizeFeedback(rows: FeedbackRow[]): FeedbackSummary {
  const summary: FeedbackSummary = {
    total: 0,
    byAction: {},
    acceptedUnchanged: 0,
    meanEditRatio: null,
    byEvidenceLevel: {},
    keptDespiteBlockingStatus: 0,
  };

  let editSum = 0;
  let editCount = 0;

  for (const row of rows) {
    const action = typeof row.action === 'string' ? row.action : null;
    if (!action) continue;
    summary.total += 1;
    summary.byAction[action] = (summary.byAction[action] ?? 0) + 1;
    // 'accepted' only, deliberately: 'liked' replaced it in the UI but means a
    // slightly weaker thing (approved, not necessarily sent), and folding the
    // two would put a step change in a series meant to be read across months.
    if (action === 'accepted') summary.acceptedUnchanged += 1;

    const ratio = row.edit_ratio === null || row.edit_ratio === undefined ? null : Number(row.edit_ratio);
    if (ratio !== null && !Number.isNaN(ratio)) {
      editSum += ratio;
      editCount += 1;
    }

    const level = typeof row.evidence_level === 'string' ? row.evidence_level : 'unknown';
    const bucket = (summary.byEvidenceLevel[level] ??= {});
    bucket[action] = (bucket[action] ?? 0) + 1;

    if (
      typeof row.admission_status === 'string' &&
      BLOCKING_STATUSES.has(row.admission_status) &&
      (action === 'accepted' ||
        action === 'edited' ||
        action === 'sent' ||
        action === 'copied' ||
        action === 'liked' ||
        action === 'alternative_selected')
    ) {
      summary.keptDespiteBlockingStatus += 1;
    }
  }

  if (editCount > 0) summary.meanEditRatio = editSum / editCount;
  return summary;
}
