import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../../api/queryDefaults';
import type { CallReport, CallType, CoachingReport } from '../../../types';

// ─── Call History (for stats tab) ────────────────────────────────────────────

export const CALL_TYPE_LABELS: Record<CallType, string> = {
  cold_call: 'Cold Call',
  discovery: 'Discovery',
  demo: 'Product Demo',
  objection_handling: 'Objection Handling',
  closing: 'Closing',
  negotiation: 'Negotiation',
};

export const GRADE_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  A: { bg: 'rgba(34,197,94,0.15)', text: '#4ade80', border: 'rgba(34,197,94,0.35)' },
  B: { bg: 'rgba(59,130,246,0.15)', text: '#60a5fa', border: 'rgba(59,130,246,0.35)' },
  C: { bg: 'rgba(234,179,8,0.15)', text: '#fbbf24', border: 'rgba(234,179,8,0.35)' },
  D: { bg: 'rgba(249,115,22,0.15)', text: '#fb923c', border: 'rgba(249,115,22,0.35)' },
  F: { bg: 'rgba(239,68,68,0.15)', text: '#f87171', border: 'rgba(239,68,68,0.35)' },
};

export function GradeBadge({ grade }: { grade: string }) {
  const s = GRADE_STYLES[grade] ?? { bg: 'rgba(77,120,255,0.1)', text: '#85a8ff', border: 'rgba(77,120,255,0.3)' };
  return (
    <div
      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold flex-shrink-0"
      style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.text }}
    >
      {grade}
    </div>
  );
}

export function PillarBar({ label, score }: { label: string; score: number }) {
  const pct = Math.round(score * 10);
  const color = score >= 7 ? '#4ade80' : score >= 5 ? '#fbbf24' : '#f87171';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span style={{ color: '#85a8ff' }}>{label}</span>
        <span className="font-medium" style={{ color: '#f0f4ff' }}>{score.toFixed(1)}</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(77,120,255,0.15)' }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

const PILLAR_LABELS: Record<string, string> = {
  hook: 'Hook', permissionToTalk: 'Permission to Talk', qualification: 'Qualification',
  valueTeaser: 'Value Teaser', nextStepBooking: 'Next Step',
  questionQuality: 'Question Quality', activeListening: 'Active Listening',
  painUncovering: 'Pain Uncovering', stakeholderMapping: 'Stakeholder Mapping', nextSteps: 'Next Steps',
  personalization: 'Personalization', storytelling: 'Storytelling', featureBenefit: 'Feature → Benefit',
  handlingQuestions: 'Handling Questions', callToAction: 'Call to Action',
  trialClose: 'Trial Close', urgency: 'Urgency', objectionHandling: 'Objection Handling',
  valueReaffirmation: 'Value Reaffirmation', commitment: 'Commitment',
  anchoring: 'Anchoring', concessionManagement: 'Concessions', valueVsPrice: 'Value vs Price',
  walkAwayDiscipline: 'Walk-Away Discipline', dealStructure: 'Deal Structure',
  listensFirst: 'Listens First', acknowledgment: 'Acknowledgment', reframe: 'Reframe',
  evidence: 'Evidence', moveForward: 'Move Forward',
};

export function ReportDetail({ report }: { report: CoachingReport }) {
  const pillars = Object.entries(report.pillars).map(([key, data]) => ({
    label: PILLAR_LABELS[key] ?? key,
    score: data.score,
    feedback: data.feedback,
  }));
  return (
    <div className="mt-4 pt-4 space-y-5" style={{ borderTop: '1px solid rgba(77,120,255,0.12)' }}>
      <p className="text-sm leading-relaxed" style={{ color: '#b9cdff' }}>{report.summary}</p>
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#85a8ff' }}>Pillar Scores</p>
        {pillars.map((p) => (
          <div key={p.label}>
            <PillarBar label={p.label} score={p.score} />
            <p className="text-xs mt-1 leading-relaxed" style={{ color: '#4d78ff' }}>{p.feedback}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.2)' }}>
          <p className="text-xs font-semibold text-green-400">Best Moment</p>
          <p className="text-xs italic" style={{ color: '#b9cdff' }}>"{report.bestMoment.quote}"</p>
          <p className="text-xs" style={{ color: '#85a8ff' }}>{report.bestMoment.why}</p>
        </div>
        <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <p className="text-xs font-semibold text-red-400">Worst Moment</p>
          <p className="text-xs italic" style={{ color: '#b9cdff' }}>"{report.worstMoment.quote}"</p>
          <p className="text-xs" style={{ color: '#85a8ff' }}>{report.worstMoment.why}</p>
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#85a8ff' }}>Top Improvements</p>
        {report.topImprovements.map((item, i) => (
          <div key={i} className="flex gap-2 text-sm" style={{ color: '#b9cdff' }}>
            <span className="font-bold flex-shrink-0" style={{ color: '#4d78ff' }}>{i + 1}.</span>
            <span>{item}</span>
          </div>
        ))}
      </div>
      <div className="rounded-xl p-3" style={{ background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.2)' }}>
        <p className="text-xs font-semibold mb-1" style={{ color: '#85a8ff' }}>Next Drill: {report.nextDrill.name}</p>
        <p className="text-xs" style={{ color: '#b9cdff' }}>{report.nextDrill.description}</p>
      </div>
    </div>
  );
}

export function HistoryCard({ report: r }: { report: CallReport }) {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const date = new Date(r.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const time = new Date(r.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const turns = r.transcript?.length ?? 0;
  const callLabel = CALL_TYPE_LABELS[r.callType as CallType] ?? r.callType;

  return (
    <div
      className="rounded-2xl p-4"
      style={{ background: 'rgba(8,16,48,0.6)', border: '1px solid rgba(77,120,255,0.15)', backdropFilter: 'blur(16px)' }}
    >
      <div className="flex items-center gap-3">
        <GradeBadge grade={r.grade ?? '?'} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold" style={{ color: '#f0f4ff' }}>{callLabel}</span>
            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(77,120,255,0.12)', color: '#85a8ff', border: '1px solid rgba(77,120,255,0.2)' }}>
              {r.language?.toUpperCase() ?? 'EN'}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-0.5 flex-wrap">
            <span className="text-xs" style={{ color: '#4d78ff' }}>{date} · {time}</span>
            <span className="text-xs" style={{ color: '#4d78ff' }}>{turns} turns</span>
            <span className="text-xs" style={{ color: '#85a8ff' }}>
              Warmth: <span className="font-semibold" style={{ color: r.warmthFinal >= 7 ? '#4ade80' : r.warmthFinal >= 4 ? '#fbbf24' : '#f87171' }}>
                {Number(r.warmthFinal).toFixed(1)}/10
              </span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => navigate('/train')}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
            style={{ border: '1px solid rgba(77,120,255,0.2)', background: 'rgba(77,120,255,0.06)', color: '#85a8ff' }}
          >
            Practice
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
            style={{ background: expanded ? 'rgba(0,51,230,0.2)' : 'rgba(0,51,230,0.12)', border: '1px solid rgba(0,120,255,0.3)', color: '#f0f4ff' }}
          >
            {expanded ? 'Hide' : 'View report'}
          </button>
        </div>
      </div>
      {expanded && r.report && <ReportDetail report={r.report} />}
    </div>
  );
}

export function CallHistorySection({ limit = 10 }: { limit?: number }) {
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
        <div className="w-7 h-7 border-2 border-[#4d78ff] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl px-4 py-3 text-sm text-red-300" style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.25)' }}>
        Failed to load call history
      </div>
    );
  }

  if (reports.length === 0) {
    return (
      <div
        className="rounded-2xl py-14 flex flex-col items-center gap-3"
        style={{ background: 'rgba(8,16,48,0.6)', border: '1px solid rgba(77,120,255,0.15)' }}
      >
        <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)' }}>
          <svg className="w-6 h-6" style={{ color: '#4d78ff' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <p className="text-sm" style={{ color: '#85a8ff' }}>No calls yet</p>
        <button
          onClick={() => window.location.href = '/train'}
          className="text-xs transition-colors"
          style={{ color: '#4d78ff' }}
        >
          Start a call to get coaching feedback →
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
            style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)', color: '#85a8ff' }}
          >
            ← Prev
          </button>
          <span className="text-xs" style={{ color: '#4d78ff' }}>{page} / {totalPages}</span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-4 py-2 text-sm font-medium rounded-lg disabled:opacity-40 transition-colors"
            style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)', color: '#85a8ff' }}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
