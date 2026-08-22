import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reportsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../../api/queryDefaults';
import { GradeBadge, PillarBar, Spinner, Card } from '../../../components/ui';
import { isRenderableReport } from '../../report/reportGuards';
import type { CallReport, CallType, CoachingReport } from '../../../types';

// ─── Call History (for stats tab) ────────────────────────────────────────────

export function ReportDetail({ report }: { report: CoachingReport }) {
  const { t } = useTranslation(['report', 'dashboard']);
  const pillars = Object.entries(report.pillars).map(([key, data]) => ({
    label: t(`report:pillars.${key}`, { defaultValue: key }),
    score: data.score,
    feedback: data.feedback,
  }));
  return (
    <div className="mt-4 pt-4 space-y-5" style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)' }}>
      {report.summary && <p className="text-sm leading-relaxed" style={{ color: 'rgb(var(--text-secondary))' }}>{report.summary}</p>}
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'rgb(var(--text-muted))' }}>{t('dashboard:history.pillarScores')}</p>
        {pillars.map((p) => (
          <div key={p.label}>
            <PillarBar label={p.label} score={p.score} />
            <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--brand)' }}>{p.feedback}</p>
          </div>
        ))}
      </div>
      {(report.bestMoment?.quote || report.worstMoment?.quote) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {report.bestMoment?.quote && (
            <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgb(var(--ok-rgb) / 0.07)', border: '1px solid rgb(var(--ok-rgb) / 0.2)' }}>
              <p className="text-xs font-semibold text-green-400">{t('dashboard:history.bestMoment')}</p>
              <p className="text-xs italic" style={{ color: 'rgb(var(--text-secondary))' }}>"{report.bestMoment.quote}"</p>
              <p className="text-xs" style={{ color: 'rgb(var(--text-muted))' }}>{report.bestMoment.why}</p>
            </div>
          )}
          {report.worstMoment?.quote && (
            <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgb(var(--bad-rgb) / 0.07)', border: '1px solid rgb(var(--bad-rgb) / 0.2)' }}>
              <p className="text-xs font-semibold text-red-400">{t('dashboard:history.worstMoment')}</p>
              <p className="text-xs italic" style={{ color: 'rgb(var(--text-secondary))' }}>"{report.worstMoment.quote}"</p>
              <p className="text-xs" style={{ color: 'rgb(var(--text-muted))' }}>{report.worstMoment.why}</p>
            </div>
          )}
        </div>
      )}
      {(report.topImprovements ?? []).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'rgb(var(--text-muted))' }}>{t('dashboard:history.topImprovements')}</p>
          {(report.topImprovements ?? []).map((item, i) => (
            <div key={i} className="flex gap-2 text-sm" style={{ color: 'rgb(var(--text-secondary))' }}>
              <span className="font-bold shrink-0" style={{ color: 'var(--brand)' }}>{i + 1}.</span>
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}
      {report.nextDrill?.name && (
        <div className="rounded-xl p-3" style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}>
          <p className="text-xs font-semibold mb-1" style={{ color: 'rgb(var(--text-muted))' }}>{t('dashboard:history.nextDrill')}: {report.nextDrill.name}</p>
          <p className="text-xs" style={{ color: 'rgb(var(--text-secondary))' }}>{report.nextDrill.description}</p>
        </div>
      )}
    </div>
  );
}

export function HistoryCard({ report: r }: { report: CallReport }) {
  const { t, i18n } = useTranslation(['dashboard', 'report', 'train']);
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const date = new Date(r.createdAt).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' });
  const time = new Date(r.createdAt).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' });
  const turns = r.transcript?.length ?? 0;
  const callLabel = t(`train:callTypes.${r.callType as CallType}`, { defaultValue: r.callType });

  return (
    <Card className="rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <GradeBadge grade={r.grade ?? '?'} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold" style={{ color: 'rgb(var(--text-primary))' }}>{callLabel}</span>
            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgb(var(--brand-rgb) / 0.12)', color: 'rgb(var(--text-muted))', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}>
              {r.language?.toUpperCase() ?? 'EN'}
            </span>
            {r.campaign && (
              <Link
                to={`/campaigns/${r.campaign.id}`}
                className="text-xs px-2 py-0.5 rounded-full hover:opacity-80 transition-opacity"
                style={{ background: 'rgba(167,139,250,0.15)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.3)' }}
              >
                {r.campaign.name}
              </Link>
            )}
          </div>
          <div className="flex items-center gap-3 mt-0.5 flex-wrap">
            <span className="text-xs" style={{ color: 'var(--brand)' }}>{date} · {time}</span>
            <span className="text-xs" style={{ color: 'var(--brand)' }}>{t('history.turns', { count: turns })}</span>
            <span className="text-xs" style={{ color: 'rgb(var(--text-muted))' }}>
              {t('history.warmth')}: <span className="font-semibold" style={{ color: r.warmthFinal >= 7 ? 'rgb(var(--ok-text))' : r.warmthFinal >= 4 ? 'rgb(var(--warn-text))' : 'rgb(var(--bad-text))' }}>
                {Number(r.warmthFinal).toFixed(1)}/10
              </span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => navigate('/train')}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
            style={{ border: '1px solid rgb(var(--brand-rgb) / 0.2)', background: 'rgb(var(--brand-rgb) / 0.06)', color: 'rgb(var(--text-muted))' }}
          >
            {t('history.practice')}
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
            style={{ background: expanded ? 'rgb(var(--brand-600-rgb) / 0.2)' : 'rgb(var(--brand-600-rgb) / 0.12)', border: '1px solid rgb(var(--accent-rgb) / 0.3)', color: 'rgb(var(--text-primary))' }}
          >
            {expanded ? t('history.hide') : t('history.viewReport')}
          </button>
        </div>
      </div>
      {expanded &&
        (isRenderableReport(r.report) ? (
          <ReportDetail report={r.report} />
        ) : (
          <p
            className="mt-4 pt-4 text-xs"
            style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)', color: 'rgb(var(--text-muted))' }}
          >
            {t('report:reportUnavailable')}
          </p>
        ))}
    </Card>
  );
}

export function CallHistorySection({ limit = 10 }: { limit?: number }) {
  const { t } = useTranslation('dashboard');
  const [page, setPage] = useState(1);
  const LIMIT = limit;
  const { data, isLoading, error } = useQuery({
    queryKey: qk.callReports(page),
    queryFn: () => reportsApi.getAll({ page, limit: LIMIT }),
    ...USER_CONTENT_QUERY,
  });
  const reports = data?.data ?? [];
  const totalPages = data ? Math.ceil(data.total / LIMIT) : 1;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="md" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl px-4 py-3 text-sm text-red-300" style={{ background: 'rgb(var(--error-rgb) / 0.1)', border: '1px solid rgb(var(--error-rgb) / 0.25)' }}>
        {t('history.failed')}
      </div>
    );
  }

  if (reports.length === 0) {
    return (
      <div
        className="rounded-2xl py-14 flex flex-col items-center gap-3"
        style={{ background: 'rgb(var(--surface-card) / 0.6)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
      >
        <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}>
          <svg className="w-6 h-6" style={{ color: 'var(--brand)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <p className="text-sm" style={{ color: 'rgb(var(--text-muted))' }}>{t('history.empty')}</p>
        <button
          onClick={() => window.location.href = '/train'}
          className="text-xs transition-colors"
          style={{ color: 'var(--brand)' }}
        >
          {t('history.emptyCta')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {reports.map((r) => <HistoryCard key={r.id} report={r} />)}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-4">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 transition-colors"
            style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)', color: 'rgb(var(--text-muted))' }}
          >
            ← Prev
          </button>
          <span className="text-xs" style={{ color: 'var(--brand)' }}>{page} / {totalPages}</span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 transition-colors"
            style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)', color: 'rgb(var(--text-muted))' }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
