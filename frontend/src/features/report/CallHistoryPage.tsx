import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reportsApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import type { CallType } from '../../types';
import { Button, buttonClass, InlineError, PageHeader, Spinner } from '../../components/ui';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/base';
import { CallReportRow } from './components/CallReportRow';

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
  const { t } = useTranslation(['report', 'train']);
  const [filter, setFilter] = useState<string>(ALL_FILTER);
  const [page, setPage] = useState(1);

  const callType = filter === ALL_FILTER ? undefined : (filter as CallType);

  const { data, isLoading, error, refetch } = useQuery({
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
      <PageHeader title={t('report:history.title')} description={t('report:history.subtitle')} />

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <ToggleGroup
        value={[filter]}
        onValueChange={(next) => {
          const picked = next[0];
          if (picked === ALL_FILTER || ALL_CALL_TYPES.includes(picked as CallType)) pick(picked);
        }}
        aria-label={t('report:history.filterLabel')}
        className="flex-wrap"
      >
        <ToggleGroupItem value={ALL_FILTER}>
          {t('report:history.filters.all')}
        </ToggleGroupItem>
        {ALL_CALL_TYPES.map((ct) => (
          <ToggleGroupItem key={ct} value={ct}>
            {t(`train:callTypes.${ct}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
        {data && (
          <p className="text-caption text-content-muted tabular-nums" aria-live="polite">
            {t('report:history.total', { count: data.total })}
          </p>
        )}
      </div>

      {isLoading && (
        <div className="flex justify-center py-20">
          <Spinner size="lg" />
        </div>
      )}

      {error && <InlineError message={t('report:history.failed')} onRetry={() => void refetch()} />}

      {!isLoading && !error && reports.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-panel border border-dashed border-brand-border px-4 py-16 text-center">
          <p className="text-label font-medium text-content-primary">
            {filter === ALL_FILTER ? t('report:history.empty') : t('report:history.emptyFiltered')}
          </p>
          <Link to="/train" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
            {t('report:history.emptyCta')}
          </Link>
        </div>
      )}

      {!isLoading && !error && reports.length > 0 && (
        <ul className="divide-y divide-brand-border overflow-hidden rounded-panel border border-brand-border bg-surface-card/60">
          {reports.map((report) => (
            <li key={report.id}>
              <CallReportRow report={report} />
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
            <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
            {t('report:history.prev')}
          </Button>
          <span className="text-caption text-content-muted tabular-nums">
            {page} / {totalPages}
          </span>
          <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
            {t('report:history.next')}
            <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
          </Button>
        </div>
      )}
    </div>
  );
}
