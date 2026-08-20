import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { problemReportsApi, type ProblemReport } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { formatDate, formatTime } from '../../../lib/format';
import { useLocale } from '../../../contexts/LocaleContext';

const PAGE_SIZE = 20;

const CATEGORY_STYLES: Record<string, string> = {
  technical: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ai_behavior: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  visual: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  language: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

function CategoryBadge({ category }: { category: string }) {
  const { t } = useTranslation('problemReports');
  const cls = CATEGORY_STYLES[category] ?? 'bg-brand/10 text-content-secondary border-brand/20';
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>
      {t(`categories.${category}`)}
    </span>
  );
}

function ReportRow({ report, onDelete, deleting }: {
  report: ProblemReport;
  onDelete: (id: string) => void;
  deleting: boolean;
}) {
  const { t } = useTranslation('problemReports');
  const { language } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-brand/5"
      >
        <CategoryBadge category={report.category} />
        <span className="flex-1 min-w-0 truncate text-sm text-content-primary">
          {report.description}
        </span>
        <span className="hidden sm:block text-xs text-content-faint shrink-0">
          {report.userEmail ?? '—'}
        </span>
        <span className="text-xs text-content-faint shrink-0">
          {formatDate(report.createdAt, language)}
        </span>
        <svg
          className={`w-4 h-4 shrink-0 text-content-muted transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="border-t border-brand/15 px-4 py-4 space-y-4">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <dt className="text-content-faint">{t('admin.user')}</dt>
              <dd className="text-content-secondary wrap-break-word">{report.userName ?? report.userEmail ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-content-faint">{t('admin.tenant')}</dt>
              <dd className="text-content-secondary wrap-break-word">{report.tenantName ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-content-faint">{t('admin.page')}</dt>
              <dd className="text-content-secondary wrap-break-word">{report.pageUrl ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-content-faint">{t('admin.submitted')}</dt>
              <dd className="text-content-secondary">
                {formatDate(report.createdAt, language)} {formatTime(report.createdAt, language)}
              </dd>
            </div>
          </dl>

          <div>
            <p className="text-xs text-content-faint mb-1">{t('admin.description')}</p>
            {/* Plain text only — never render report content as HTML. */}
            <p className="text-sm text-content-primary whitespace-pre-wrap wrap-break-word">
              {report.description}
            </p>
          </div>

          <div>
            <p className="text-xs text-content-faint mb-1">{t('admin.screenshot')}</p>
            {report.screenshotUrl ? (
              <a href={report.screenshotUrl} target="_blank" rel="noreferrer">
                <img
                  src={report.screenshotUrl}
                  alt="screenshot"
                  className="max-h-80 w-auto rounded-lg border border-brand/20"
                />
              </a>
            ) : (
              <p className="text-sm text-content-faint">{t('admin.noScreenshot')}</p>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onDelete(report.id)}
              disabled={deleting}
              className="px-3 py-1.5 text-xs font-medium text-red-300 border border-red-500/30 rounded-lg hover:bg-red-500/10 disabled:opacity-50"
            >
              {t('admin.delete')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProblemReportsTab() {
  const { t } = useTranslation('problemReports');
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: qk.problemReports(page),
    queryFn: () => problemReportsApi.list({ page, limit: PAGE_SIZE }),
    ...ADMIN_LIVE_QUERY,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => problemReportsApi.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['problem-reports'] }),
  });

  const reports = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (isLoading) {
    return <div className="flex justify-center py-16"><Spinner /></div>;
  }

  if (reports.length === 0) {
    return <div className="text-center py-16 text-sm text-content-faint">{t('admin.empty')}</div>;
  }

  return (
    <div className="space-y-3">
      {reports.map((r) => (
        <ReportRow
          key={r.id}
          report={r}
          onDelete={(id) => deleteMutation.mutate(id)}
          deleting={deleteMutation.isPending}
        />
      ))}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 pt-4">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-3 py-1.5 text-xs text-content-muted border border-brand/20 rounded-lg hover:bg-brand/10 disabled:opacity-40"
          >
            {t('admin.prev')}
          </button>
          <span className="text-xs text-content-faint">{page} / {totalPages}</span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="px-3 py-1.5 text-xs text-content-muted border border-brand/20 rounded-lg hover:bg-brand/10 disabled:opacity-40"
          >
            {t('admin.next')}
          </button>
        </div>
      )}
    </div>
  );
}
