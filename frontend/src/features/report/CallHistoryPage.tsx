import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reportsApi } from '../../api/gateway';
import type { CallType } from '../../types';
import { ReportCard } from './components/ReportCard';
import { Spinner } from '../../components/ui';
import { cardClass } from '../../lib/styles';

const ALL_FILTER = '__all__';
const ALL_CALL_TYPES: CallType[] = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation'];

export function CallHistoryPage() {
  const { t } = useTranslation(['report', 'train']);
  const [filter, setFilter] = useState<string>(ALL_FILTER);
  const [page, setPage] = useState(1);
  const LIMIT = 10;

  const { data, isLoading, error } = useQuery({
    queryKey: ['call-reports', page],
    queryFn: () => reportsApi.getAll({ page, limit: LIMIT }),
  });

  const allReports = data?.data ?? [];
  const filtered = filter === ALL_FILTER
    ? allReports
    : allReports.filter((r) => r.callType === filter);

  const totalPages = data ? Math.ceil(data.total / LIMIT) : 1;

  return (
    <div className="max-w-[min(1100px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-content-primary">{t('report:history.title')}</h1>
        <p className="text-sm text-content-muted mt-1">
          {t('report:history.subtitle')}
          {data && <span className="ml-2 text-brand">{t('report:history.total', { count: data.total })}</span>}
        </p>
      </div>

      {/* Filters */}
      {data && (
        <div className="flex gap-2 flex-wrap mb-5">
          <button
            onClick={() => setFilter(ALL_FILTER)}
            className="px-3 py-1 rounded-lg text-xs font-medium transition-all"
            style={{
              background: filter === ALL_FILTER ? 'rgb(var(--brand-600-rgb) / 0.2)' : 'rgb(var(--surface-page) / 0.5)',
              border: filter === ALL_FILTER ? '2px solid rgb(var(--accent-rgb) / 0.5)' : '2px solid rgb(var(--brand-rgb) / 0.15)',
              color: filter === ALL_FILTER ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
            }}
          >
            {t('report:history.filters.all')}
          </button>
          {ALL_CALL_TYPES.map((ct) => (
            <button
              key={ct}
              onClick={() => setFilter(ct)}
              className="px-3 py-1 rounded-lg text-xs font-medium transition-all"
              style={{
                background: filter === ct ? 'rgb(var(--brand-600-rgb) / 0.2)' : 'rgb(var(--surface-page) / 0.5)',
                border: filter === ct ? '2px solid rgb(var(--accent-rgb) / 0.5)' : '2px solid rgb(var(--brand-rgb) / 0.15)',
                color: filter === ct ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
              }}
            >
              {t(`train:callTypes.${ct}`)}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      )}

      {error && (
        <div
          className="rounded-xl px-4 py-3 text-sm text-red-300"
          style={{ background: 'rgb(var(--error-rgb) / 0.1)', border: '1px solid rgb(var(--error-rgb) / 0.25)' }}
        >
          {t('report:history.failed')}
        </div>
      )}

      {!isLoading && !error && filtered.length === 0 && (
        <div className={`${cardClass} rounded-2xl py-20 flex flex-col items-center gap-3`}>
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center"
            style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
          >
            <svg className="w-7 h-7 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <p className="text-sm text-content-muted">{t('report:history.empty')}</p>
          <a href="/train" className="text-xs text-brand hover:text-content-muted transition-colors">
            {t('report:history.emptyCta')}
          </a>
        </div>
      )}

      {!isLoading && !error && filtered.length > 0 && (
        <div className="space-y-3">
          {filtered.map((r) => (
            <ReportCard key={r.id} report={r} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-6">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 text-content-muted transition-colors hover:text-content-primary"
            style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
          >
            {t('report:history.prev')}
          </button>
          <span className="text-xs text-brand">{page} / {totalPages}</span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 text-content-muted transition-colors hover:text-content-primary"
            style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
          >
            {t('report:history.next')}
          </button>
        </div>
      )}
    </div>
  );
}
