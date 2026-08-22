import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reportsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { GRADE_STYLES, GRADE_FALLBACK } from '../../../lib/styles';
import type { CallType } from '../../../types';

/**
 * The dashboard's tail: the last few coached calls, one line each (`STITCH_BRIEF.md` D1).
 *
 * A separate component from `CallHistorySection`, which is the same data as a stack of expandable
 * cards. That one belongs on `/reports`, where reading a report without leaving the list is the
 * point; here the whole block has to stay shorter than the calendar above it, so a row is a link to
 * the report and nothing more.
 *
 * Its own query key rather than `callReports(1)`: `/reports` reads that key at ten rows a page, and
 * two queries sharing a key with different `limit`s means whichever mounted first decides what the
 * other renders.
 *
 * The row is labelled with the campaign name where there is one and the call type otherwise. D1 asks
 * for the prospect's company, and `call_reports` has no column for it and nothing to derive one from
 * — the same divergence the sidebar's Calls dropdown records, and the same fix (a Phase 4 item in
 * §10), not a migration inside a screen phase.
 */

const LIMIT = 5;

export function RecentCalls() {
  const { t, i18n } = useTranslation(['dashboard', 'train']);

  const { data, isLoading, error } = useQuery({
    queryKey: qk.dashboardRecentCalls,
    queryFn: () => reportsApi.getAll({ page: 1, limit: LIMIT }),
    ...USER_CONTENT_QUERY,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner size="md" />
      </div>
    );
  }

  if (error) {
    return (
      <p className="rounded-card border border-danger-border bg-danger-surface px-4 py-3 text-label text-danger-on">
        {t('history.failed')}
      </p>
    );
  }

  const reports = data?.data ?? [];

  if (reports.length === 0) {
    return (
      <div className="rounded-card border border-brand-border bg-surface-card/60 px-4 py-8 text-center">
        <p className="text-label text-content-muted">{t('history.empty')}</p>
        <Link to="/train" className="mt-1 inline-block text-label text-brand-on hover:underline">
          {t('history.emptyCta')}
        </Link>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-brand-border overflow-hidden rounded-card border border-brand-border bg-surface-card/60">
      {reports.map((report) => {
        const grade = GRADE_STYLES[report.grade] ?? GRADE_FALLBACK;
        return (
          <li key={report.id}>
            <Link
              to={`/report/${report.id}`}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-surface"
            >
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-control text-label font-bold"
                style={{ background: grade.bg, border: `1px solid ${grade.border}`, color: grade.text }}
              >
                {report.grade}
              </span>
              <span className="min-w-0 flex-1 truncate text-label text-content-primary">
                {report.campaign?.name ?? t(`train:callTypes.${report.callType as CallType}`, { defaultValue: report.callType })}
              </span>
              <span className="shrink-0 text-caption text-content-muted">
                {t(`train:callTypes.${report.callType as CallType}`, { defaultValue: report.callType })}
              </span>
              <span className="shrink-0 text-caption text-content-muted tabular-nums">
                {new Date(report.createdAt).toLocaleDateString(i18n.language, {
                  day: 'numeric',
                  month: 'short',
                })}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
