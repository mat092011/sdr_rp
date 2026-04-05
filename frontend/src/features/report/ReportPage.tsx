import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { aiApi } from '../../api/gateway';
import type { CoachingReport, TranscriptTurn, CallType } from '../../types';

interface CallSessionData {
  callType: CallType;
  transcript: TranscriptTurn[];
  warmthFinal: number;
  startedAt: number | null;
}

interface LocationState {
  session?: CallSessionData;
}

const GRADE_COLORS: Record<string, string> = {
  A: 'text-green-600 bg-green-100',
  B: 'text-blue-600 bg-blue-100',
  C: 'text-yellow-600 bg-yellow-100',
  D: 'text-orange-600 bg-orange-100',
  F: 'text-red-600 bg-red-100',
};

const PILLAR_COLORS = ['#3b82f6', '#8b5cf6', '#06b6d4', '#f59e0b', '#10b981'];

function ScoreBar({ label, score, feedback }: { label: string; score: number; feedback: string }) {
  const pct = Math.round(score * 10);
  const color = score >= 7 ? 'bg-green-500' : score >= 5 ? 'bg-yellow-400' : 'bg-red-400';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="font-semibold text-gray-900">{score.toFixed(1)}/10</span>
      </div>
      <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-gray-500 leading-relaxed">{feedback}</p>
    </div>
  );
}

function OverallGauge({ score, grade }: { score: number; grade: string }) {
  const gradeStyle = GRADE_COLORS[grade] ?? 'text-gray-600 bg-gray-100';

  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold ${gradeStyle}`}>
        {grade}
      </div>
      <div className="text-3xl font-bold text-gray-900">{score.toFixed(0)}</div>
      <div className="text-xs text-gray-500">Overall score</div>
    </div>
  );
}

function TalkRatioBar({ ratio }: { ratio: number }) {
  const repPct = Math.round(ratio * 100);
  const prospectPct = 100 - repPct;
  const isGood = repPct <= 50;

  return (
    <div>
      <div className="flex items-center justify-between text-xs font-medium text-gray-500 mb-1">
        <span>You ({repPct}%)</span>
        <span>Prospect ({prospectPct}%)</span>
      </div>
      <div className="h-3 rounded-full overflow-hidden flex">
        <div
          className={`h-full transition-all duration-700 ${isGood ? 'bg-blue-500' : 'bg-orange-400'}`}
          style={{ width: `${repPct}%` }}
        />
        <div className="h-full bg-gray-200 flex-1" />
      </div>
      <p className="text-xs text-gray-500 mt-1">
        {isGood ? 'Good talk ratio — you are listening well.' : 'You are talking too much. Aim for under 50%.'}
      </p>
    </div>
  );
}

export function ReportPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const locationState = location.state as LocationState | null;
  const callSession = locationState?.session;

  const [report, setReport] = useState<CoachingReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!callSession || report) return;

    const durationSeconds = callSession.startedAt
      ? Math.round((Date.now() - callSession.startedAt) / 1000)
      : 300;

    setIsLoading(true);
    aiApi
      .coach({
        callType: callSession.callType,
        transcript: callSession.transcript,
        finalWarmth: callSession.warmthFinal,
        durationSeconds,
      })
      .then((res) => {
        setReport(res.report);
      })
      .catch((err: Error) => {
        setError(err.message);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  if (!callSession) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <p className="text-gray-500 text-sm mb-4">No call data found.</p>
        <button
          onClick={() => navigate('/train')}
          className="text-sm font-medium text-brand-600 hover:underline"
        >
          Start a call
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 flex flex-col items-center gap-4 text-center">
        <div className="w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-gray-500">Analysing your call performance...</p>
        <p className="text-xs text-gray-400">This usually takes 10–20 seconds</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-700 mb-4">
          {error}
        </div>
        <button
          onClick={() => navigate('/train')}
          className="text-sm font-medium text-brand-600 hover:underline"
        >
          Back to training
        </button>
      </div>
    );
  }

  if (!report) return null;

  const pillars = [
    { key: 'opening', label: 'Opening', data: report.pillars.opening },
    { key: 'discovery', label: 'Discovery', data: report.pillars.discovery },
    { key: 'valueProposition', label: 'Value Prop', data: report.pillars.valueProposition },
    { key: 'objectionHandling', label: 'Objections', data: report.pillars.objectionHandling },
    { key: 'closing', label: 'Closing', data: report.pillars.closing },
  ];

  const chartData = pillars.map((p) => ({ name: p.label, score: p.data.score }));

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Coaching Report</h1>
          <p className="text-sm text-gray-500 mt-1 capitalize">
            {callSession.callType.replace(/_/g, ' ')} call — {callSession.transcript.length} turns
          </p>
        </div>
        <button
          onClick={() => navigate('/train')}
          className="text-sm font-medium text-gray-500 hover:text-gray-900"
        >
          New call
        </button>
      </div>

      {/* Overview card */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <OverallGauge score={report.overallScore} grade={report.grade} />
          <div className="flex-1">
            <p className="text-sm text-gray-700 leading-relaxed mb-4">{report.summary}</p>
            <TalkRatioBar ratio={report.talkRatio} />
          </div>
        </div>
      </div>

      {/* Pillar chart */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Performance by Pillar</h2>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barSize={36}>
              <XAxis dataKey="name" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 10]} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} width={24} />
              <Tooltip
                formatter={(value: number) => [value.toFixed(1), 'Score']}
                contentStyle={{ borderRadius: 8, fontSize: 12 }}
              />
              <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                {chartData.map((_, index) => (
                  <Cell key={index} fill={PILLAR_COLORS[index % PILLAR_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Pillar details */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="text-sm font-semibold text-gray-900 mb-5">Pillar Breakdown</h2>
        <div className="space-y-5">
          {pillars.map((p) => (
            <ScoreBar key={p.key} label={p.label} score={p.data.score} feedback={p.data.feedback} />
          ))}
        </div>
      </div>

      {/* Best / worst moments */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-green-50 border border-green-200 rounded-2xl p-5">
          <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2">Best moment</p>
          <blockquote className="text-sm text-gray-800 italic leading-relaxed mb-2">
            "{report.bestMoment.quote}"
          </blockquote>
          <p className="text-xs text-green-700">{report.bestMoment.why}</p>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5">
          <p className="text-xs font-semibold text-red-600 uppercase tracking-wide mb-2">Worst moment</p>
          <blockquote className="text-sm text-gray-800 italic leading-relaxed mb-2">
            "{report.worstMoment.quote}"
          </blockquote>
          <p className="text-xs text-red-600">{report.worstMoment.why}</p>
        </div>
      </div>

      {/* Top improvements */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Top Improvements</h2>
        <ol className="space-y-2">
          {report.topImprovements.map((item, i) => (
            <li key={i} className="flex gap-3 text-sm text-gray-700">
              <span className="flex-shrink-0 w-5 h-5 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold">
                {i + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Next drill */}
      <div className="bg-brand-50 border border-brand-200 rounded-2xl p-6">
        <p className="text-xs font-semibold text-brand-700 uppercase tracking-wide mb-1">Next drill</p>
        <p className="text-sm font-semibold text-gray-900 mb-1">{report.nextDrill.name}</p>
        <p className="text-sm text-gray-600">{report.nextDrill.description}</p>
        <button
          onClick={() => navigate('/train')}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700"
        >
          Practice now
        </button>
      </div>
    </div>
  );
}
