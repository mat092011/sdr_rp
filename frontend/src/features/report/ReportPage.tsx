import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { aiApi, reportsApi, trainSessionApi, GatewayError } from '../../api/gateway';
import type { CallReport, CoachingReport, TranscriptTurn, CallType, Difficulty, Personality, CampaignContext } from '../../types';
import { ScoreBar } from './components/ScoreBar';
import { OverallGauge } from './components/OverallGauge';
import { TalkRatioBar } from './components/TalkRatioBar';
import { TranscriptView } from './components/TranscriptView';
import { Spinner } from '../../components/ui';
import { findWorstRepTurn } from './findWorstRepTurn';
import { isRenderableReport } from './reportGuards';

interface CallSessionData {
  callType: CallType;
  transcript: TranscriptTurn[];
  warmthFinal: number;
  startedAt: number | null;
  /**
   * Known call length, for a report built after the fact. `startedAt` alone cannot serve: the
   * duration below is measured against `Date.now()`, which is right when the report follows the
   * call and wrong by hours for a call recovered from an abandoned draft.
   */
  durationSeconds?: number;
  campaignId?: string;
  persona?: { name: string; title: string; company: string; personality?: Personality };
  difficulty?: Difficulty;
  language?: string;
  campaignContext?: CampaignContext;
}

interface LocationState {
  session?: CallSessionData;
  reportId?: string;
}

const PILLAR_COLORS = ['#3b82f6', '#8b5cf6', '#06b6d4', '#f59e0b', '#10b981'];

export function ReportPage() {
  const { t } = useTranslation(['report', 'train', 'common']);
  const location = useLocation();
  const navigate = useNavigate();
  const { id: routeReportId } = useParams();
  const locationState = location.state as LocationState | null;
  const callSession = locationState?.session;
  // `/report/:id` is the addressable form (§5.2) — what the sidebar and call
  // history link to, and what survives a reload. The `location.state` id is the
  // legacy in-session hand-off and stays only so a back-nav into an older entry
  // still resolves rather than offering to re-run the coach.
  const savedReportId = routeReportId ?? locationState?.reportId;

  const [report, setReport] = useState<CoachingReport | null>(null);
  const [saved, setSaved] = useState<CallReport | null>(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(callSession || savedReportId));
  const [error, setError] = useState<string | null>(null);
  // A call the rep never spoke in (ended right after the opener, or speech never captured) has
  // nothing to coach. Shown as a calm empty-state, not a red error — the gateway rejects it too.
  const [insufficient, setInsufficient] = useState(false);

  const loadReport = () => {
    setError(null);
    setInsufficient(false);

    // Reload / back-nav after a successful generation: fetch the persisted report
    // instead of generating (and billing) a duplicate.
    if (savedReportId) {
      setIsLoading(true);
      reportsApi
        .getOne(savedReportId)
        .then((res) => {
          setSaved(res);
          if (isRenderableReport(res.report)) setReport(res.report);
          else setError(t('report:reportUnavailable'));
        })
        .catch((err: Error) => setError(err.message))
        .finally(() => setIsLoading(false));
      return;
    }

    if (!callSession) {
      setIsLoading(false);
      return;
    }

    // Skip the (guaranteed-to-fail, billed) coach call when the rep never spoke.
    const hasRepTurn = callSession.transcript.some(
      (turn) => turn.role === 'rep' && turn.content.trim().length > 0,
    );
    if (!hasRepTurn) {
      setInsufficient(true);
      setIsLoading(false);
      return;
    }

    const durationSeconds =
      callSession.durationSeconds ??
      (callSession.startedAt ? Math.round((Date.now() - callSession.startedAt) / 1000) : 300);

    setIsLoading(true);
    aiApi
      .coach({
        callType: callSession.callType,
        transcript: callSession.transcript,
        finalWarmth: callSession.warmthFinal,
        durationSeconds,
        campaignId: callSession.campaignId,
        persona: callSession.persona,
        difficulty: callSession.difficulty,
        campaignContext: callSession.campaignContext,
      })
      .then((res) => {
        if (!isRenderableReport(res.report)) {
          setError(t('report:reportUnavailable'));
          return;
        }
        setReport(res.report);
        // Coach report saved → finalize any lingering in-progress draft (belt-and-suspenders;
        // End Call already completes it, but this clears it if that call failed).
        void trainSessionApi.completeSession().catch(() => {});
        // Move to the report's own URL. It used to stay on `/report` and carry the
        // id in history state, which meant a reload lost the report entirely and
        // there was nothing to link a rep to afterwards. Replacing rather than
        // pushing keeps Back going to the call, not to a stale generating screen.
        if (res.reportId) {
          navigate(`/report/${res.reportId}`, { replace: true });
        }
      })
      .catch((err: Error) => {
        // Defense in depth: the gateway also rejects a rep-less transcript with this code.
        if (err instanceof GatewayError && err.code === 'INSUFFICIENT_TRANSCRIPT') {
          setInsufficient(true);
          return;
        }
        setError(err.message);
      })
      .finally(() => {
        setIsLoading(false);
      });
  };

  useEffect(() => {
    loadReport();
    // Load or generate the coaching report once on mount; location state is read
    // for its initial values only and must not retrigger the coach call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const transcript = callSession?.transcript ?? saved?.transcript ?? [];
  const callType = callSession?.callType ?? saved?.callType;

  if (!callSession && !savedReportId) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <p className="text-content-muted text-sm mb-4">{t('report:empty')}</p>
        <button
          onClick={() => navigate('/train')}
          className="text-sm font-medium text-brand hover:text-content-muted transition-colors"
        >
          {t('report:startCall')}
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 flex flex-col items-center gap-4 text-center">
        <Spinner size="lg" />
        <p className="text-sm text-content-muted">{t('report:loading')}</p>
        <p className="text-xs text-brand">{t('report:loadingHint')}</p>
      </div>
    );
  }

  if (insufficient) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <p className="text-content-muted text-sm mb-4">{t('report:notEnoughConversation')}</p>
        <button
          onClick={() => navigate('/train')}
          className="text-sm font-medium text-brand hover:text-content-muted transition-colors"
        >
          {t('report:startCall')}
        </button>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div
          className="rounded-xl p-6 text-sm text-red-300 mb-4"
          style={{ background: 'rgb(var(--bad-rgb) / 0.08)', border: '1px solid rgb(var(--bad-rgb) / 0.25)' }}
        >
          {error ?? t('report:reportUnavailable')}
        </div>
        <div className="flex items-center justify-center gap-4">
          <button
            onClick={loadReport}
            style={{ background: 'var(--brand-gradient)' }}
            className="px-4 py-2 text-sm font-semibold text-white rounded-lg hover:opacity-90 transition-opacity"
          >
            {t('common:actions.retry')}
          </button>
          <button
            onClick={() => navigate('/train')}
            className="text-sm font-medium text-brand hover:text-content-muted transition-colors"
          >
            {t('report:backToTraining')}
          </button>
        </div>
      </div>
    );
  }

  const pillars = Object.entries(report.pillars).map(([key, data]) => ({
    key,
    label: t(`report:pillars.${key}`, { defaultValue: key }),
    data,
  }));

  const chartData = pillars.map((p) => ({ name: p.label, score: p.data.score }));

  const callTypeLabel = callType
    ? t(`train:callTypes.${callType}`, { defaultValue: callType.replace(/_/g, ' ') })
    : '';

  // "Practice now": restart the call from just before the rep's worst line, seeding all prior
  // turns as context. Needs persona/difficulty (threaded from the live session); falls back to a
  // plain new call if those are missing.
  const handlePracticeFromWorst = () => {
    if (!callSession || !callSession.persona || callSession.difficulty == null) {
      navigate('/train');
      return;
    }
    const badIdx = findWorstRepTurn(transcript, report.worstMoment?.quote);
    const prefix = transcript.slice(0, badIdx);
    const path = callSession.campaignId ? `/train?campaignId=${callSession.campaignId}` : '/train';
    navigate(path, {
      state: {
        resume: {
          callType: callSession.callType,
          persona: callSession.persona,
          difficulty: callSession.difficulty,
          language: callSession.language ?? 'en',
          transcript: prefix,
          warmthScore: 5,
          campaignId: callSession.campaignId,
        },
      },
    });
  };

  const CARD_STYLE = {
    background: 'rgba(255,255,255,0.02)',
    border: '1px solid rgb(var(--brand-rgb) / 0.12)',
  } as const;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">{t('report:title')}</h1>
          <p className="text-sm text-content-muted mt-1">
            {t('report:subtitleTurns', { type: callTypeLabel, count: transcript.length })}
          </p>
        </div>
        <button
          onClick={() => navigate('/train')}
          className="text-sm font-medium text-content-muted hover:text-content-primary transition-colors"
        >
          {t('report:newCall')}
        </button>
      </div>

      {/* Overview card */}
      <div style={CARD_STYLE} className="rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <OverallGauge score={report.overallScore} grade={report.grade ?? '?'} />
          <div className="flex-1">
            {report.summary && <p className="text-sm text-[#d0dcff] leading-relaxed mb-4">{report.summary}</p>}
            {typeof report.talkRatio === 'number' && <TalkRatioBar ratio={report.talkRatio} />}
          </div>
        </div>
      </div>

      {/* Pillar chart */}
      <div style={CARD_STYLE} className="rounded-2xl p-6">
        <h2 className="text-sm font-semibold text-content-primary mb-4">{t('report:performanceByPillar')}</h2>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barSize={36}>
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'rgb(var(--text-muted))' }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 10]} tick={{ fontSize: 12, fill: 'rgb(var(--text-muted))' }} axisLine={false} tickLine={false} width={24} />
              <Tooltip
                formatter={(value: number) => [value.toFixed(1), t('report:scoreTooltip')]}
                contentStyle={{
                  borderRadius: 8,
                  fontSize: 12,
                  background: 'rgb(var(--surface-page) / 0.95)',
                  border: '1px solid rgb(var(--brand-rgb) / 0.25)',
                  color: 'rgb(var(--text-primary))',
                }}
                cursor={{ fill: 'rgb(var(--brand-rgb) / 0.08)' }}
                labelStyle={{ color: 'rgb(var(--text-muted))' }}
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
      <div style={CARD_STYLE} className="rounded-2xl p-6">
        <h2 className="text-sm font-semibold text-content-primary mb-5">{t('report:pillarBreakdown')}</h2>
        <div className="space-y-5">
          {pillars.map((p) => (
            <ScoreBar key={p.key} label={p.label} score={p.data.score} feedback={p.data.feedback} />
          ))}
        </div>
      </div>

      {/* Best / worst moments */}
      {(report.bestMoment?.quote || report.worstMoment?.quote) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {report.bestMoment?.quote && (
            <div
              className="rounded-2xl p-5"
              style={{ background: 'rgb(var(--ok-rgb) / 0.07)', border: '1px solid rgb(var(--ok-rgb) / 0.25)' }}
            >
              <p className="text-xs font-semibold text-green-400 uppercase tracking-wide mb-2">{t('report:bestMoment')}</p>
              <blockquote className="text-sm text-[#d0dcff] italic leading-relaxed mb-2">
                "{report.bestMoment.quote}"
              </blockquote>
              <p className="text-xs text-green-300">{report.bestMoment.why}</p>
            </div>
          )}
          {report.worstMoment?.quote && (
            <div
              className="rounded-2xl p-5"
              style={{ background: 'rgb(var(--bad-rgb) / 0.07)', border: '1px solid rgb(var(--bad-rgb) / 0.25)' }}
            >
              <p className="text-xs font-semibold text-red-400 uppercase tracking-wide mb-2">{t('report:worstMoment')}</p>
              <blockquote className="text-sm text-[#d0dcff] italic leading-relaxed mb-2">
                "{report.worstMoment.quote}"
              </blockquote>
              <p className="text-xs text-red-300">{report.worstMoment.why}</p>
            </div>
          )}
        </div>
      )}

      {/* Top improvements */}
      {(report.topImprovements ?? []).length > 0 && (
      <div style={CARD_STYLE} className="rounded-2xl p-6">
        <h2 className="text-sm font-semibold text-content-primary mb-4">{t('report:topImprovements')}</h2>
        <ol className="space-y-2">
          {(report.topImprovements ?? []).map((item, i) => (
            <li key={i} className="flex gap-3 text-sm text-[#d0dcff]">
              <span
                className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-content-muted"
                style={{ background: 'rgb(var(--brand-rgb) / 0.15)', border: '1px solid rgb(var(--brand-rgb) / 0.3)' }}
              >
                {i + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </div>
      )}

      {/* Next drill */}
      {report.nextDrill?.name && (
      <div
        className="rounded-2xl p-6"
        style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.25)' }}
      >
        <p className="text-xs font-semibold text-brand uppercase tracking-wide mb-1">{t('report:nextDrill')}</p>
        <p className="text-sm font-semibold text-content-primary mb-1">{report.nextDrill.name}</p>
        <p className="text-sm text-content-muted">{report.nextDrill.description}</p>
        <button
          onClick={handlePracticeFromWorst}
          style={{ background: 'var(--brand-gradient)' }}
          className="mt-4 px-4 py-2 text-sm font-semibold text-white rounded-lg hover:opacity-90 transition-opacity"
        >
          {t('report:practiceNow')}
        </button>
      </div>
      )}

      {/* Full transcript */}
      <TranscriptView transcript={transcript} />
    </div>
  );
}
