/**
 * The generate-quality dashboard, aggregated in Postgres.
 *
 * The route used to pull up to 5,000 `usage_events` rows and fold them in Node.
 * That was correct and bounded, but the cap silently changed what the dashboard
 * meant once a tenant got busy: a truncated window looks like a quiet one, and
 * `truncated: true` is a footnote nobody reads while comparing two numbers.
 *
 * Everything the summary reads lives in the `metadata` jsonb, so the fold is
 * expressible as three grouped queries. `summarizeQuality`, `compareQuality`
 * and `summarizeFeedback` remain exported and tested — they are the
 * specification this has to match, and quality-metrics.test asserts both paths
 * agree over the same rows.
 *
 * The window split is the one subtle part. `compareQuality` splits at the
 * **median row**, not the median timestamp, taking `floor(n/2)` as "earlier".
 * `ntile(2)` would put the extra odd row in the first bucket instead of the
 * second, so the split is written out as `row_number() <= n/2` — integer
 * division, matching the JS. A timestamp midpoint would have changed what the
 * trend means on bursty traffic, which is exactly when it is being read.
 */
import { sql, type Kysely } from 'kysely';
import type { DB } from '../types/db.js';
import type { QualitySummary, QualityTrend } from './quality-metrics.service.js';
import type { FeedbackSummary } from './feedback.service.js';

export interface QualityWindow {
  since: Date;
  tenantId?: string;
}

/** The metadata keys counted per distinct value, and the summary field each fills. */
const DIMENSIONS = [
  ['admissionStatus', 'byAdmissionStatus'],
  ['admissionReason', 'byAdmissionReason'],
  ['evidenceLevel', 'byEvidenceLevel'],
  ['ownerFit', 'byOwnerFit'],
  ['capabilityFit', 'byCapabilityFit'],
  ['proofFit', 'byProofFit'],
] as const;

function emptySummary(): QualitySummary {
  return {
    total: 0,
    suppressed: 0,
    failedValidation: 0,
    retried: 0,
    signalResolved: 0,
    byAdmissionStatus: {},
    byAdmissionReason: {},
    byEvidenceLevel: {},
    byOwnerFit: {},
    byCapabilityFit: {},
    byProofFit: {},
    byFeature: {},
    hardViolations: {},
    softViolations: {},
    gateSeen: false,
  };
}

/**
 * `WHERE` shared by all three queries, plus the half assignment.
 *
 * `n/2` is integer division on a bigint, so `rn <= n/2` selects exactly
 * `floor(n/2)` rows — the same slice `compareQuality` takes.
 */
function windowed(db: Kysely<DB>, { since, tenantId }: QualityWindow) {
  const tenantFilter = tenantId ? sql`AND tenant_id = ${tenantId}` : sql``;
  return sql`
    SELECT
      feature,
      metadata,
      CASE WHEN row_number() OVER (ORDER BY created_at) <= (count(*) OVER ())/2 THEN 1 ELSE 2 END AS half
    FROM usage_events
    WHERE feature IN ('generate', 'sequences')
      AND created_at >= ${since}
      ${tenantFilter}
  `;
}

interface ScalarRow {
  half: number;
  total: string;
  suppressed: string;
  failed_validation: string;
  retried: string;
  signal_resolved: string;
  gate_seen: boolean | null;
}

interface DimensionRow {
  half: number;
  dim: string;
  key: string;
  count: string;
}

interface ViolationRow {
  half: number;
  kind: string;
  code: string;
  count: string;
}

/**
 * Summary for the whole window plus the earlier/later halves, in three round
 * trips rather than one per row.
 */
export async function aggregateQuality(
  db: Kysely<DB>,
  window: QualityWindow,
): Promise<{ rowCount: number; summary: QualitySummary; trend: QualityTrend }> {
  const base = windowed(db, window);

  // Only string-typed values are counted, because the JS `bump` ignores
  // anything else; without the check a numeric metadata field would appear in
  // the SQL totals and not the Node ones.
  const dimensionSelects = DIMENSIONS.map(
    ([key]) => sql`
      SELECT half, ${key}::text AS dim, metadata->>${key} AS key FROM base
      WHERE jsonb_typeof(metadata->${key}) = 'string'
    `,
  );

  const [scalars, dimensions, violations] = await Promise.all([
    sql<ScalarRow>`
      WITH base AS (${base})
      SELECT
        half,
        count(*) AS total,
        count(*) FILTER (WHERE metadata->>'suppressed' = 'true') AS suppressed,
        count(*) FILTER (WHERE metadata->>'valid' = 'false') AS failed_validation,
        count(*) FILTER (WHERE metadata->>'retried' = 'true') AS retried,
        count(*) FILTER (WHERE metadata->>'signalResolved' = 'true') AS signal_resolved,
        bool_or(metadata->>'gateEnabled' = 'true') AS gate_seen
      FROM base
      GROUP BY half
    `.execute(db),

    sql<DimensionRow>`
      WITH base AS (${base})
      SELECT dim, key, half, count(*) AS count FROM (
        ${sql.join(
          [...dimensionSelects, sql`SELECT half, 'feature'::text AS dim, feature AS key FROM base`],
          sql` UNION ALL `,
        )}
      ) d
      WHERE key IS NOT NULL AND key <> ''
      GROUP BY dim, key, half
    `.execute(db),

    sql<ViolationRow>`
      WITH base AS (${base})
      SELECT half, kind, code, count(*) AS count FROM (
        SELECT half, 'hard'::text AS kind, jsonb_array_elements_text(metadata->'hardViolations') AS code
          FROM base WHERE jsonb_typeof(metadata->'hardViolations') = 'array'
        UNION ALL
        SELECT half, 'soft'::text AS kind, jsonb_array_elements_text(metadata->'softViolations') AS code
          FROM base WHERE jsonb_typeof(metadata->'softViolations') = 'array'
      ) v
      GROUP BY half, kind, code
    `.execute(db),
  ]);

  const halves: Record<number, QualitySummary> = { 1: emptySummary(), 2: emptySummary() };

  for (const row of scalars.rows) {
    const s = halves[row.half];
    if (!s) continue;
    s.total = Number(row.total);
    s.suppressed = Number(row.suppressed);
    s.failedValidation = Number(row.failed_validation);
    s.retried = Number(row.retried);
    s.signalResolved = Number(row.signal_resolved);
    s.gateSeen = row.gate_seen === true;
  }

  const FIELD_BY_DIM = new Map<string, keyof QualitySummary>([
    ...DIMENSIONS.map(([key, field]) => [key, field] as [string, keyof QualitySummary]),
    ['feature', 'byFeature'],
  ]);

  for (const row of dimensions.rows) {
    const field = FIELD_BY_DIM.get(row.dim);
    const s = halves[row.half];
    if (!field || !s) continue;
    (s[field] as Record<string, number>)[row.key] = Number(row.count);
  }

  for (const row of violations.rows) {
    const s = halves[row.half];
    if (!s) continue;
    const target = row.kind === 'hard' ? s.hardViolations : s.softViolations;
    target[row.code] = Number(row.count);
  }

  const earlier = halves[1] as QualitySummary;
  const later = halves[2] as QualitySummary;
  const summary = mergeSummaries(earlier, later);

  const codes = new Set([...Object.keys(earlier.hardViolations), ...Object.keys(later.hardViolations)]);
  const hardViolationDelta: Record<string, number> = {};
  for (const code of codes) {
    const delta = (later.hardViolations[code] ?? 0) - (earlier.hardViolations[code] ?? 0);
    if (delta !== 0) hardViolationDelta[code] = delta;
  }

  return { rowCount: summary.total, summary, trend: { earlier, later, hardViolationDelta } };
}

/** The whole window is the two halves added together, field by field. */
function mergeSummaries(a: QualitySummary, b: QualitySummary): QualitySummary {
  const out = emptySummary();
  out.total = a.total + b.total;
  out.suppressed = a.suppressed + b.suppressed;
  out.failedValidation = a.failedValidation + b.failedValidation;
  out.retried = a.retried + b.retried;
  out.signalResolved = a.signalResolved + b.signalResolved;
  out.gateSeen = a.gateSeen || b.gateSeen;

  const maps = [
    'byAdmissionStatus',
    'byAdmissionReason',
    'byEvidenceLevel',
    'byOwnerFit',
    'byCapabilityFit',
    'byProofFit',
    'byFeature',
    'hardViolations',
    'softViolations',
  ] as const;

  for (const field of maps) {
    const merged = out[field];
    for (const source of [a[field], b[field]]) {
      for (const [key, count] of Object.entries(source)) merged[key] = (merged[key] ?? 0) + count;
    }
  }

  return out;
}

interface FeedbackScalarRow {
  total: string;
  accepted_unchanged: string;
  mean_edit_ratio: string | null;
  kept_despite: string;
}

interface FeedbackGroupRow {
  action: string;
  evidence_level: string | null;
  count: string;
}

/** Statuses the admission policy would have refused. Mirrors feedback.service. */
const BLOCKING_STATUSES = ['wrong_owner', 'capability_mismatch', 'needs_research', 'insufficient_evidence'];
const KEPT_ACTIONS = ['accepted', 'edited', 'sent', 'copied', 'alternative_selected'];

export async function aggregateFeedback(db: Kysely<DB>, { since, tenantId }: QualityWindow): Promise<FeedbackSummary> {
  const tenantFilter = tenantId ? sql`AND tenant_id = ${tenantId}` : sql``;
  const base = sql`
    SELECT action, edit_ratio, admission_status, evidence_level
    FROM generation_feedback
    WHERE created_at >= ${since} AND action IS NOT NULL ${tenantFilter}
  `;

  const [scalars, groups] = await Promise.all([
    sql<FeedbackScalarRow>`
      WITH base AS (${base})
      SELECT
        count(*) AS total,
        count(*) FILTER (WHERE action = 'accepted') AS accepted_unchanged,
        avg(edit_ratio) FILTER (WHERE edit_ratio IS NOT NULL) AS mean_edit_ratio,
        count(*) FILTER (
          WHERE admission_status = ANY(${BLOCKING_STATUSES}) AND action = ANY(${KEPT_ACTIONS})
        ) AS kept_despite
      FROM base
    `.execute(db),

    sql<FeedbackGroupRow>`
      WITH base AS (${base})
      SELECT action, evidence_level, count(*) AS count FROM base GROUP BY action, evidence_level
    `.execute(db),
  ]);

  const row = scalars.rows[0];
  const byAction: Record<string, number> = {};
  const byEvidenceLevel: Record<string, Record<string, number>> = {};

  for (const g of groups.rows) {
    byAction[g.action] = (byAction[g.action] ?? 0) + Number(g.count);
    // Null evidence_level buckets under 'unknown', matching the JS.
    const level = g.evidence_level ?? 'unknown';
    const bucket = (byEvidenceLevel[level] ??= {});
    bucket[g.action] = (bucket[g.action] ?? 0) + Number(g.count);
  }

  return {
    total: Number(row?.total ?? 0),
    byAction,
    acceptedUnchanged: Number(row?.accepted_unchanged ?? 0),
    meanEditRatio: row?.mean_edit_ratio === null || row?.mean_edit_ratio === undefined ? null : Number(row.mean_edit_ratio),
    byEvidenceLevel,
    keptDespiteBlockingStatus: Number(row?.kept_despite ?? 0),
  };
}
