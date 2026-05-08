import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { usageApi, reportsApi } from '../../api/gateway';
import type { CallReport, CallType, CoachingReport, UsageDaily } from '../../types';

// ─── Goals ──────────────────────────────────────────────────────────────────

interface Goals {
  daily: number;
  weekly: number;
  monthly: number;
}

const DEFAULT_GOALS: Goals = { daily: 5, weekly: 25, monthly: 100 };
const goalsKey = (userId: string) => `nb_goals_${userId}`;

function useGoals(userId: string) {
  const [goals, setGoals] = useState<Goals>(() => {
    try {
      const raw = localStorage.getItem(goalsKey(userId));
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.daily && parsed.weekly && parsed.monthly ? parsed : DEFAULT_GOALS;
    } catch {
      return DEFAULT_GOALS;
    }
  });

  const save = (g: Goals) => {
    localStorage.setItem(goalsKey(userId), JSON.stringify(g));
    setGoals(g);
  };

  return { goals, save };
}

// ─── Circle Goal Meter ───────────────────────────────────────────────────────

const RADIUS = 38;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function CircleGoalMeter({
  label,
  current,
  target,
}: {
  label: string;
  current: number;
  target: number;
}) {
  const pct = target > 0 ? Math.min(current / target, 1) : 0;
  const offset = CIRCUMFERENCE * (1 - pct);
  const color = pct >= 1 ? '#4ade80' : pct >= 0.6 ? '#fbbf24' : '#4d78ff';

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        <svg width="100" height="100" viewBox="0 0 100 100">
          {/* Background ring */}
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="rgba(77,120,255,0.15)"
            strokeWidth="7"
          />
          {/* Progress arc */}
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
            transform="rotate(-90 50 50)"
            style={{ transition: 'stroke-dashoffset 0.5s ease, stroke 0.3s ease' }}
          />
        </svg>
        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-bold" style={{ color: '#f0f4ff', lineHeight: 1 }}>
            {current}
          </span>
          <span className="text-xs" style={{ color: '#4d78ff', lineHeight: 1 }}>
            / {target}
          </span>
        </div>
      </div>
      <span className="text-xs font-medium" style={{ color: '#85a8ff' }}>
        {label}
      </span>
    </div>
  );
}

// ─── Goal Modal ──────────────────────────────────────────────────────────────

function GoalModal({
  goals,
  onSave,
  onClose,
}: {
  goals: Goals;
  onSave: (g: Goals) => void;
  onClose: () => void;
}) {
  const [daily, setDaily] = useState(String(goals.daily));
  const [weekly, setWeekly] = useState(String(goals.weekly));
  const [monthly, setMonthly] = useState(String(goals.monthly));

  const handleSave = () => {
    const d = Math.max(1, parseInt(daily) || 1);
    const w = Math.max(1, parseInt(weekly) || 1);
    const m = Math.max(1, parseInt(monthly) || 1);
    onSave({ daily: d, weekly: w, monthly: m });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(3,11,26,0.8)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl p-6 space-y-5"
        style={{
          background: 'rgba(8,16,48,0.95)',
          border: '1px solid rgba(77,120,255,0.25)',
          backdropFilter: 'blur(20px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>
          Set Goals
        </h3>
        <p className="text-xs" style={{ color: '#85a8ff' }}>
          Target number of calls to complete each period.
        </p>

        {[
          { label: 'Daily goal', value: daily, set: setDaily },
          { label: 'Weekly goal', value: weekly, set: setWeekly },
          { label: 'Monthly goal', value: monthly, set: setMonthly },
        ].map(({ label, value, set }) => (
          <div key={label} className="space-y-1">
            <label className="text-xs font-medium" style={{ color: '#85a8ff' }}>
              {label}
            </label>
            <input
              type="number"
              min="1"
              value={value}
              onChange={(e) => set(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#4d78ff]"
              style={{
                background: 'rgba(77,120,255,0.08)',
                border: '1px solid rgba(77,120,255,0.2)',
                color: '#f0f4ff',
              }}
            />
          </div>
        ))}

        <div className="flex gap-2 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-xl text-sm font-medium transition-colors"
            style={{
              background: 'rgba(77,120,255,0.08)',
              border: '1px solid rgba(77,120,255,0.15)',
              color: '#85a8ff',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex-1 py-2 rounded-xl text-sm font-medium transition-colors"
            style={{
              background: 'rgba(0,51,230,0.25)',
              border: '1px solid rgba(0,120,255,0.4)',
              color: '#f0f4ff',
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Feature Card ────────────────────────────────────────────────────────────

interface FeatureCardProps {
  to: string;
  label: string;
  description: string;
  icon: React.ReactNode;
}

function FeatureCard({ to, label, description, icon }: FeatureCardProps) {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(to)}
      className="flex flex-col items-start gap-3 rounded-2xl p-5 text-left w-full transition-all hover:scale-[1.02] active:scale-[0.98]"
      style={{
        background: 'rgba(8,16,48,0.6)',
        border: '1px solid rgba(77,120,255,0.15)',
        backdropFilter: 'blur(16px)',
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.border = '1px solid rgba(77,120,255,0.4)';
        (e.currentTarget as HTMLElement).style.background = 'rgba(8,16,48,0.85)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.border = '1px solid rgba(77,120,255,0.15)';
        (e.currentTarget as HTMLElement).style.background = 'rgba(8,16,48,0.6)';
      }}
    >
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: 'rgba(77,120,255,0.12)', border: '1px solid rgba(77,120,255,0.2)' }}
      >
        {icon}
      </div>
      <div>
        <p className="text-sm font-semibold" style={{ color: '#f0f4ff' }}>
          {label}
        </p>
        <p className="text-xs mt-0.5" style={{ color: '#85a8ff' }}>
          {description}
        </p>
      </div>
    </button>
  );
}

// ─── Feature card icons ──────────────────────────────────────────────────────

const IconPhone = () => (
  <svg className="w-5 h-5" style={{ color: '#4d78ff' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
  </svg>
);

const IconEnvelope = () => (
  <svg className="w-5 h-5" style={{ color: '#4d78ff' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const IconBriefcase = () => (
  <svg className="w-5 h-5" style={{ color: '#4d78ff' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const IconSearch = () => (
  <svg className="w-5 h-5" style={{ color: '#4d78ff' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
  </svg>
);

// ─── Stat Card ───────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number | string;
  color: string;
}) {
  return (
    <div
      className="rounded-2xl p-5 flex flex-col gap-2"
      style={{
        background: 'rgba(8,16,48,0.6)',
        border: '1px solid rgba(77,120,255,0.15)',
        backdropFilter: 'blur(16px)',
      }}
    >
      <span className="text-xs font-medium uppercase tracking-wide" style={{ color: '#85a8ff' }}>
        {label}
      </span>
      <span className="text-3xl font-bold" style={{ color }}>
        {value}
      </span>
    </div>
  );
}

// ─── Call History (for stats tab) ────────────────────────────────────────────

const CALL_TYPE_LABELS: Record<CallType, string> = {
  cold_call: 'Cold Call',
  discovery: 'Discovery',
  demo: 'Product Demo',
  objection_handling: 'Objection Handling',
  closing: 'Closing',
  negotiation: 'Negotiation',
};

const GRADE_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  A: { bg: 'rgba(34,197,94,0.15)', text: '#4ade80', border: 'rgba(34,197,94,0.35)' },
  B: { bg: 'rgba(59,130,246,0.15)', text: '#60a5fa', border: 'rgba(59,130,246,0.35)' },
  C: { bg: 'rgba(234,179,8,0.15)', text: '#fbbf24', border: 'rgba(234,179,8,0.35)' },
  D: { bg: 'rgba(249,115,22,0.15)', text: '#fb923c', border: 'rgba(249,115,22,0.35)' },
  F: { bg: 'rgba(239,68,68,0.15)', text: '#f87171', border: 'rgba(239,68,68,0.35)' },
};

function GradeBadge({ grade }: { grade: string }) {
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

function PillarBar({ label, score }: { label: string; score: number }) {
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

function HistoryCard({ report: r }: { report: CallReport }) {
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

function CallHistorySection() {
  const [page, setPage] = useState(1);
  const LIMIT = 10;
  const { data, isLoading, error } = useQuery({
    queryKey: ['call-reports', page],
    queryFn: () => reportsApi.getAll({ page, limit: LIMIT }),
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

// ─── Goals progress helpers ──────────────────────────────────────────────────

function sumField(rows: UsageDaily[], field: keyof UsageDaily): number {
  return rows.reduce((acc, row) => acc + (Number(row[field]) || 0), 0);
}

function lastN(rows: UsageDaily[], n: number): UsageDaily[] {
  return rows.slice(-n);
}

// ─── Dashboard Page ──────────────────────────────────────────────────────────

type Tab = 'dashboard' | 'statistics';

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [goalModalOpen, setGoalModalOpen] = useState(false);

  const { goals, save: saveGoals } = useGoals(user?.id ?? '');

  const { data: summary } = useQuery({
    queryKey: ['usage-summary'],
    queryFn: () => usageApi.getSummary(),
    enabled: !!user,
  });

  const { data: stats } = useQuery({
    queryKey: ['usage-stats'],
    queryFn: () => usageApi.getStats(),
    enabled: !!user,
  });

  const today = summary?.today;
  const last30 = summary?.last30Days ?? [];

  const dailyProgress = today?.callsCompleted ?? 0;
  const weeklyProgress = sumField(lastN(last30, 7), 'callsCompleted');
  const monthlyProgress = sumField(last30, 'callsCompleted');

  const CARD_BG = {
    background: 'rgba(8,16,48,0.6)',
    border: '1px solid rgba(77,120,255,0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
  };

  const tabCls = (t: Tab) =>
    `px-5 py-2 rounded-xl text-sm font-medium transition-all ${
      tab === t
        ? 'text-[#f0f4ff]'
        : 'text-[#85a8ff] hover:text-[#f0f4ff]'
    }`;

  return (
    <div style={{ minHeight: '100vh' }}>
      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Tab bar */}
        <div
          className="inline-flex gap-1 rounded-2xl p-1 mb-8"
          style={{ background: 'rgba(8,16,48,0.6)', border: '1px solid rgba(77,120,255,0.15)' }}
        >
          <button
            className={tabCls('dashboard')}
            style={tab === 'dashboard' ? { background: 'rgba(0,51,230,0.25)', border: '1px solid rgba(0,120,255,0.35)' } : {}}
            onClick={() => setTab('dashboard')}
          >
            Dashboard
          </button>
          <button
            className={tabCls('statistics')}
            style={tab === 'statistics' ? { background: 'rgba(0,51,230,0.25)', border: '1px solid rgba(0,120,255,0.35)' } : {}}
            onClick={() => setTab('statistics')}
          >
            Statistics
          </button>
        </div>

        {/* ── Dashboard tab ─────────────────────────────────────────── */}
        {tab === 'dashboard' && (
          <div className="space-y-8">
            {/* Goals section */}
            <section className="rounded-2xl p-6 space-y-5" style={CARD_BG}>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Goals</h2>
                  <p className="text-xs mt-0.5" style={{ color: '#85a8ff' }}>Calls completed this period</p>
                </div>
                <button
                  onClick={() => setGoalModalOpen(true)}
                  className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                  style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)', color: '#85a8ff' }}
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  Set Goals
                </button>
              </div>

              <div className="flex items-center justify-around py-2">
                <CircleGoalMeter label="Daily" current={dailyProgress} target={goals.daily} />
                <CircleGoalMeter label="Weekly" current={weeklyProgress} target={goals.weekly} />
                <CircleGoalMeter label="Monthly" current={monthlyProgress} target={goals.monthly} />
              </div>
            </section>

            {/* Feature cards */}
            <section className="space-y-3">
              <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Quick Access</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <FeatureCard
                  to="/train"
                  label="Train"
                  description="Simulate sales calls"
                  icon={<IconPhone />}
                />
                <FeatureCard
                  to="/generate"
                  label="Generate Email"
                  description="Create cold emails"
                  icon={<IconEnvelope />}
                />
                <FeatureCard
                  to="/campaigns"
                  label="Campaigns"
                  description="Manage campaigns"
                  icon={<IconBriefcase />}
                />
                <FeatureCard
                  to="/research"
                  label="Research"
                  description="Research prospects"
                  icon={<IconSearch />}
                />
              </div>
            </section>
          </div>
        )}

        {/* ── Statistics tab ────────────────────────────────────────── */}
        {tab === 'statistics' && (
          <div className="space-y-8">
            {/* Stat cards */}
            <section className="space-y-3">
              <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Overview</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <StatCard
                  label="Total Calls"
                  value={stats?.totalCalls ?? '—'}
                  color="#4d78ff"
                />
                <StatCard
                  label="Successful Calls"
                  value={stats?.successfulCalls ?? '—'}
                  color="#4ade80"
                />
                <StatCard
                  label="Emails Generated"
                  value={stats?.totalEmails ?? '—'}
                  color="#a78bfa"
                />
              </div>
            </section>

            {/* Call history */}
            <section className="space-y-3">
              <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Call History</h2>
              <CallHistorySection />
            </section>
          </div>
        )}
      </main>

      {goalModalOpen && (
        <GoalModal
          goals={goals}
          onSave={saveGoals}
          onClose={() => setGoalModalOpen(false)}
        />
      )}
    </div>
  );
}
