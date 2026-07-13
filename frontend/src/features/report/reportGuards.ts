import type { CoachingReport } from '../../types';

/**
 * Whether a stored/generated report has the minimal shape the report UI needs.
 * Older rows may contain unparsed model output (e.g. `{ raw: "..." }`).
 */
export function isRenderableReport(report: unknown): report is CoachingReport {
  const r = report as CoachingReport | null | undefined;
  return (
    !!r &&
    typeof r === 'object' &&
    typeof r.overallScore === 'number' &&
    !!r.pillars &&
    typeof r.pillars === 'object' &&
    Object.keys(r.pillars).length > 0
  );
}
