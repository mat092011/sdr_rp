/**
 * Aggregates generation telemetry into the segments that explain quality.
 *
 * Deliberately not a single pass rate. The V7 evaluation scored 37.5% overall
 * while passing 9 of 10 cases that actually had aligned evidence — the aggregate
 * hid both the real drafting quality and the real problem, which was that
 * ineligible inputs were being turned into emails at all. Every number below is
 * reported per segment so those two populations stay separable.
 *
 * Aggregation is a pure function over rows so it can be tested without a
 * database; the route supplies the rows.
 */

/** One usage_events row, narrowed to the metadata this reads. */
export interface QualityEventRow {
  feature?: string | null;
  created_at?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface QualitySummary {
  total: number;
  /** Requests where generation was declined by the admission gate. */
  suppressed: number;
  /** Requests that produced copy failing validation even after the repair pass. */
  failedValidation: number;
  /** Requests that needed the repair attempt. */
  retried: number;
  /** Share of requests whose signal came from a research run, not typed prose. */
  signalResolved: number;
  byAdmissionStatus: Record<string, number>;
  byAdmissionReason: Record<string, number>;
  byEvidenceLevel: Record<string, number>;
  byOwnerFit: Record<string, number>;
  byCapabilityFit: Record<string, number>;
  byProofFit: Record<string, number>;
  byFeature: Record<string, number>;
  /** Violation code -> count. The rate rising is how a prompt regression shows. */
  hardViolations: Record<string, number>;
  softViolations: Record<string, number>;
  /** True when the admission gate was on for at least one request in the window. */
  gateSeen: boolean;
}

function bump(counter: Record<string, number>, key: unknown): void {
  if (typeof key !== 'string' || !key) return;
  counter[key] = (counter[key] ?? 0) + 1;
}

function bumpAll(counter: Record<string, number>, keys: unknown): void {
  if (!Array.isArray(keys)) return;
  for (const key of keys) bump(counter, key);
}

export function summarizeQuality(rows: QualityEventRow[]): QualitySummary {
  const summary: QualitySummary = {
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

  for (const row of rows) {
    const meta = row.metadata ?? {};
    summary.total += 1;
    bump(summary.byFeature, row.feature ?? 'unknown');

    if (meta.suppressed === true) summary.suppressed += 1;
    if (meta.retried === true) summary.retried += 1;
    if (meta.signalResolved === true) summary.signalResolved += 1;
    if (meta.gateEnabled === true) summary.gateSeen = true;

    // `valid: false` means the repair attempt did not save it. Absent means the
    // route did not report validity (e.g. a suppressed request), which is not a
    // failure.
    if (meta.valid === false) summary.failedValidation += 1;

    bump(summary.byAdmissionStatus, meta.admissionStatus);
    bump(summary.byAdmissionReason, meta.admissionReason);
    bump(summary.byEvidenceLevel, meta.evidenceLevel);
    bump(summary.byOwnerFit, meta.ownerFit);
    bump(summary.byCapabilityFit, meta.capabilityFit);
    bump(summary.byProofFit, meta.proofFit);
    bumpAll(summary.hardViolations, meta.hardViolations);
    bumpAll(summary.softViolations, meta.softViolations);
  }

  return summary;
}

/**
 * Split the window in half and compare, so a regression is visible without
 * needing a stored baseline.
 *
 * Only reports codes whose count moved: an unchanged list of violations is noise
 * when you are looking for what changed.
 */
export interface QualityTrend {
  earlier: QualitySummary;
  later: QualitySummary;
  /** Violation code -> (later - earlier). Positive means getting worse. */
  hardViolationDelta: Record<string, number>;
}

export function compareQuality(rows: QualityEventRow[]): QualityTrend {
  // Rows arrive newest-first from the query; sort ascending so "earlier" means
  // earlier in time rather than earlier in the result set.
  const sorted = [...rows].sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')));
  const midpoint = Math.floor(sorted.length / 2);
  const earlier = summarizeQuality(sorted.slice(0, midpoint));
  const later = summarizeQuality(sorted.slice(midpoint));

  const codes = new Set([...Object.keys(earlier.hardViolations), ...Object.keys(later.hardViolations)]);
  const hardViolationDelta: Record<string, number> = {};
  for (const code of codes) {
    const delta = (later.hardViolations[code] ?? 0) - (earlier.hardViolations[code] ?? 0);
    if (delta !== 0) hardViolationDelta[code] = delta;
  }

  return { earlier, later, hardViolationDelta };
}
