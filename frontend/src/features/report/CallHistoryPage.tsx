import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reportsApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import type { CallType } from '../../types';
import { Spinner } from '../../components/ui';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/base';
import { GRADE_STYLES, GRADE_FALLBACK, warmthColor } from '../../lib/styles';
import { formatDate } from '../../lib/format';

/**
 * Call history (T7) — the full list behind the sidebar's Calls arrow.
 *
 * Two changes from the screen this replaces, both of them removals.
 *
 * **A row opens the report instead of expanding into it.** Every row used to hold a collapsed copy
 * of the whole coach report — pillars, quotes, improvements, transcript — which is the report page
 * rendered twice from two components. `/report/:id` exists as of Phase 2 (§5.2), so the list can be
 * a list.
 *
 * **The filter is a real filter.** It used to fetch a page of ten and filter that array, so
 * "Discovery" showed however many of the newest ten happened to be discovery calls while the pager
 * still counted every call type. It is a query parameter now, and the count follows it.
 */

const ALL_FILTER = '__all__';
const ALL_CALL_TYPES: CallType[] = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation'];
const LIMIT = 20;

export function CallHistoryPage() {
  const { t, i18n } = useTranslation(['report', 'train']);
  const [filter, setFilter] = useState<string>(ALL_FILTER);
  const [page, setPage] = useState(1);

  const callType = filter === ALL_FILTER ? undefined : (filter as CallType);

  const { data, isLoading, error } = useQuery({
    queryKey: qk.callReportPage(page, filter),
    queryFn: () => reportsApi.getAll({ page, limit: LIMIT, callType }),
    // `USER_CONTENT_QUERY` already carries `keepPreviousData`, which is what keeps the list on
    // screen through a page change instead of blanking it and letting the filter row jump up.
    ...USER_CONTENT_QUERY,
  });

  const reports = data?.data ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  const pick = (next: string) => {
    setFilter(next);
    // Page 3 of "all calls" is rarely page 3 of "negotiation", and is often past the end of it.
    setPage(1);
  };

  return (
    <div className="mx-auto w-[min(1100px,92%)] space-y-5 py-8">
      <header>
        <h1 className="text-heading font-semibold text-content-primary">{t('report:history.title')}</h1>
        <p className="mt-0.5 text-label text-content-muted">
          {t('report:history.subtitle')}
          {data && (
            <span className="ml-2 text-content-secondary">
              {t('report:history.total', { count: data.total })}
            </span>
          )}
        </p>
      </header>

      <ToggleGroup
        value={[filter]}
        onValueChange={(next) => {
          const picked = next[0];
          if (picked === ALL_FILTER || ALL_CALL_TYPES.includes(picked as CallType)) pick(picked);
        }}
        aria-label={t('report:history.filterLabel')}
        className="flex-wrap"
      >
        <ToggleGroupItem value={ALL_FILTER} className="px-2.5 py-1 text-caption">
          {t('report:history.filters.all')}
        </ToggleGroupItem>
        {ALL_CALL_TYPES.map((ct) => (
          <ToggleGroupItem key={ct} value={ct} className="px-2.5 py-1 text-caption">
            {t(`train:callTypes.${ct}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {isLoading && (
        <div className="flex justify-center py-20">
          <Spinner size="lg" />
        </div>
      )}

      {error && (
        <p className="rounded-card border border-danger-border bg-danger-surface px-4 py-3 text-label text-danger-on">
          {t('report:history.failed')}
        </p>
      )}

      {!isLoading && !error && reports.length === 0 && (
        <div className="rounded-panel border border-brand-border bg-surface-card/60 px-4 py-16 text-center">
          <p className="text-label text-content-muted">
            {filter === ALL_FILTER ? t('report:history.empty') : t('report:history.emptyFiltered')}
          </p>
          <Link to="/train" className="mt-1 inline-block text-label text-brand-on hover:underline">
            {t('report:history.emptyCta')}
          </Link>
        </div>
      )}

      {!isLoading && !error && reports.length > 0 && (
        <ul className="divide-y divide-brand-border overflow-hidden rounded-panel border border-brand-border bg-surface-card/60">
          {reports.map((report) => {
            const grade = GRADE_STYLES[report.grade] ?? GRADE_FALLBACK;
            const warmth = warmthColor(report.warmthFinal);
            return (
              <li key={report.id}>
                <Link
                  to={`/report/${report.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-surface"
                >
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-control text-label font-bold"
                    style={{ background: grade.bg, border: `1px solid ${grade.border}`, color: grade.text }}
                  >
                    {report.grade ?? '?'}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label text-content-primary">
                      {report.campaign?.name ??
                        t(`train:callTypes.${report.callType}`, { defaultValue: report.callType })}
                    </span>
                    <span className="block truncate text-caption text-content-muted">
                      {t(`train:callTypes.${report.callType}`, { defaultValue: report.callType })}
                      {' · '}
                      {report.language?.toUpperCase() ?? 'EN'}
                    </span>
                  </span>

                  <span className="hidden shrink-0 text-caption tabular-nums sm:block" style={{ color: warmth.text }}>
                    {Number(report.warmthFinal).toFixed(1)}
                  </span>
                  <span className="hidden w-20 shrink-0 text-right text-caption text-content-muted sm:block">
                    {t('report:history.turns', { count: report.transcript?.length ?? 0 })}
                  </span>
                  <span className="w-20 shrink-0 text-right text-caption text-content-muted tabular-nums">
                    {formatDate(report.createdAt, i18n.language, { day: 'numeric', month: 'short' })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="rounded-control border border-brand-border px-3 py-1.5 text-label text-content-secondary transition-colors hover:bg-brand-surface disabled:opacity-40"
          >
            {t('report:history.prev')}
          </button>
          <span className="text-caption text-content-muted tabular-nums">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="rounded-control border border-brand-border px-3 py-1.5 text-label text-content-secondary transition-colors hover:bg-brand-surface disabled:opacity-40"
          >
            {t('report:history.next')}
          </button>
        </div>
      )}
    </div>
  );
}
