import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/gateway';
import type { CallReport, CallType, CoachingReport } from '../../types';

const CARD_STYLE = {
  background: 'var(--bg-panel)',
  border: '1px solid rgba(77, 120, 255, 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

const CALL_TYPE_LABELS: Record<CallType, string> = {
  cold_call: 'Cold Call',
  discovery: 'Discovery',
  demo: 'Product Demo',
  objection_handling: 'Objection Handling',
  closing: 'Closing',
  negotiation: 'Negotiation',
};

const GRADE_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  A: { bg: 'rgba(34, 197, 94, 0.15)', text: '#4ade80', border: 'rgba(34, 197, 94, 0.35)' },
  B: { bg: 'rgba(59, 130, 246, 0.15)', text: '#60a5fa', border: 'rgba(59, 130, 246, 0.35)' },
  C: { bg: 'rgba(234, 179, 8, 0.15)', text: '#fbbf24', border: 'rgba(234, 179, 8, 0.35)' },
  D: { bg: 'rgba(249, 115, 22, 0.15)', text: '#fb923c', border: 'rgba(249, 115, 22, 0.35)' },
  F: { bg: 'rgba(239, 68, 68, 0.15)', text: '#f87171', border: 'rgba(239, 68, 68, 0.35)' },
};

function GradeBadge({ grade }: { grade: string }) {
  const s = GRADE_STYLES[grade] ?? { bg: 'rgba(77,120,255,0.1)', text: 'var(--text-secondary)', border: 'rgba(77,120,255,0.3)' };
  return (
    <div
      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold flex-shrink-0"
      style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.text }}
    >
      {grade}
    </div>
  );
}

function WarmthDot({ score }: { score: number }) {
  const color = score >= 7 ? '#4ade80' : score >= 4 ? '#fbbf24' : '#f87171';
  return (
    <span className="text-xs font-semibold" style={{ color }}>
      {Number(score).toFixed(1)}/10
    </span>
  );
}

function PillarBar({ label, score }: { label: string; score: number }) {
  const pct = Math.round(score * 10);
  const color = score >= 7 ? '#4ade80' : score >= 5 ? '#fbbf24' : '#f87171';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-theme-secondary">{label}</span>
        <span className="text-theme-text font-medium">{score.toFixed(1)}</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-panel-border)' }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

function ReportDetail({ report }: { report: CoachingReport }) {
  const pillars = [
    { label: 'Opening', score: report.pillars.opening.score, feedback: report.pillars.opening.feedback },
    { label: 'Discovery', score: report.pillars.discovery.score, feedback: report.pillars.discovery.feedback },
    { label: 'Value Prop', score: report.pillars.valueProposition.score, feedback: report.pillars.valueProposition.feedback },
    { label: 'Objections', score: report.pillars.objectionHandling.score, feedback: report.pillars.objectionHandling.feedback },
    { label: 'Closing', score: report.pillars.closing.score, feedback: report.pillars.closing.feedback },
  ];

  return (
    <div className="mt-4 pt-4 space-y-5" style={{ borderTop: '1px solid rgba(77,120,255,0.12)' }}>
      {/* Summary */}
      <p className="text-sm text-theme-secondary leading-relaxed">{report.summary}</p>

      {/* Pillars */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-theme-secondary uppercase tracking-wide">Pillar Scores</p>
        {pillars.map((p) => (
          <div key={p.label}>
            <PillarBar label={p.label} score={p.score} />
            <p className="text-xs text-brand-400 dark:text-brand-400 mt-1 leading-relaxed">{p.feedback}</p>
          </div>
        ))}
      </div>

      {/* Best / Worst */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.2)' }}>
          <p className="text-xs font-semibold text-green-400">Best Moment</p>
          <p className="text-xs text-theme-secondary italic">"{report.bestMoment.quote}"</p>
          <p className="text-xs text-theme-secondary">{report.bestMoment.why}</p>
        </div>
        <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <p className="text-xs font-semibold text-red-400">Worst Moment</p>
          <p className="text-xs text-theme-secondary italic">"{report.worstMoment.quote}"</p>
          <p className="text-xs text-theme-secondary">{report.worstMoment.why}</p>
        </div>
      </div>

      {/* Improvements */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-theme-secondary uppercase tracking-wide">Top Improvements</p>
        {report.topImprovements.map((item, i) => (
          <div key={i} className="flex gap-2 text-sm text-theme-secondary">
            <span className="text-brand-400 dark:text-brand-400 font-bold flex-shrink-0">{i + 1}.</span>
            <span>{item}</span>
          </div>
        ))}
      </div>

      {/* Next drill */}
      <div className="rounded-xl p-3" style={{ background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.2)' }}>
        <p className="text-xs font-semibold text-theme-secondary mb-1">Next Drill: {report.nextDrill.name}</p>
        <p className="text-xs text-theme-secondary">{report.nextDrill.description}</p>
      </div>
    </div>
  );
}

function ReportCard({ report: callReport }: { report: CallReport }) {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();

  const date = new Date(callReport.createdAt).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
  const time = new Date(callReport.createdAt).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit',
  });
  const turnCount = callReport.transcript?.length ?? 0;
  const callLabel = CALL_TYPE_LABELS[callReport.callType as CallType] ?? callReport.callType;

  return (
    <div className="rounded-2xl p-4" style={CARD_STYLE}>
      {/* Header row */}
      <div className="flex items-center gap-3">
        <GradeBadge grade={callReport.grade ?? '?'} />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-theme-text">{callLabel}</span>
            <span
              className="text-xs px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(77,120,255,0.12)', color: 'var(--text-secondary)', border: '1px solid rgba(77,120,255,0.2)' }}
            >
              {callReport.language?.toUpperCase() ?? 'EN'}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-0.5 flex-wrap">
            <span className="text-xs text-brand-400 dark:text-brand-400">{date} · {time}</span>
            <span className="text-xs text-brand-400 dark:text-brand-400">{turnCount} turns</span>
            <span className="text-xs text-theme-secondary">Warmth: <WarmthDot score={callReport.warmthFinal} /></span>
            {callReport.report?.overallScore != null && (
              <span className="text-xs text-theme-secondary">Score: <span className="text-theme-text font-medium">{callReport.report.overallScore}/100</span></span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => navigate('/train')}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-theme-secondary hover:text-theme-text"
            style={{ border: '1px solid rgba(77,120,255,0.2)', background: 'rgba(77,120,255,0.06)' }}
          >
            Practice
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-theme-text"
            style={{
              background: expanded ? 'rgba(0,51,230,0.2)' : 'rgba(0,51,230,0.12)',
              border: '1px solid rgba(0,120,255,0.3)',
            }}
          >
            {expanded ? 'Hide' : 'View report'}
          </button>
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && callReport.report && <ReportDetail report={callReport.report} />}
    </div>
  );
}

const ALL_FILTER = '__all__';

const ALL_CALL_TYPES: CallType[] = ['cold_call', 'discovery', 'demo', 'objection_handling', 'closing'];

export function CallHistoryPage() {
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
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-theme-text">Call History</h1>
        <p className="text-sm text-theme-secondary mt-1">
          All your past call coaching reports
          {data && <span className="ml-2 text-brand-400 dark:text-brand-400">({data.total} total)</span>}
        </p>
      </div>

      {/* Filters */}
      {data && (
        <div className="flex gap-2 flex-wrap mb-5">
          <button
            onClick={() => setFilter(ALL_FILTER)}
            className="px-3 py-1 rounded-lg text-xs font-medium transition-all"
            style={{
              background: filter === ALL_FILTER ? 'rgba(0,51,230,0.2)' : 'rgba(3,11,26,0.5)',
              border: filter === ALL_FILTER ? '2px solid rgba(0,120,255,0.5)' : '2px solid rgba(77,120,255,0.15)',
              color: filter === ALL_FILTER ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            All
          </button>
          {ALL_CALL_TYPES.map((ct) => (
            <button
              key={ct}
              onClick={() => setFilter(ct)}
              className="px-3 py-1 rounded-lg text-xs font-medium transition-all"
              style={{
                background: filter === ct ? 'rgba(0,51,230,0.2)' : 'rgba(3,11,26,0.5)',
                border: filter === ct ? '2px solid rgba(0,120,255,0.5)' : '2px solid rgba(77,120,255,0.15)',
                color: filter === ct ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {CALL_TYPE_LABELS[ct]}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-[#4d78ff] border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {error && (
        <div
          className="rounded-xl px-4 py-3 text-sm text-red-300"
          style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.25)' }}
        >
          Failed to load reports
        </div>
      )}

      {!isLoading && !error && filtered.length === 0 && (
        <div className="rounded-2xl py-20 flex flex-col items-center gap-3" style={CARD_STYLE}>
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center"
            style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }}
          >
            <svg className="w-7 h-7 text-brand-400 dark:text-brand-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <p className="text-sm text-theme-secondary">No reports yet</p>
          <a href="/train" className="text-xs text-brand-400 dark:text-brand-400 hover:text-theme-secondary transition-colors">
            Start a call to get coaching feedback →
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
            className="px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 text-theme-secondary transition-colors hover:text-theme-text"
            style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }}
          >
            ← Prev
          </button>
          <span className="text-xs text-brand-400 dark:text-brand-400">{page} / {totalPages}</span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 text-theme-secondary transition-colors hover:text-theme-text"
            style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
