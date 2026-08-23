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
          className="text-label font-medium text-brand-on transition-colors hover:text-content-primary"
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
        <p className="text-caption text-content-muted">{t('report:loadingHint')}</p>
      </div>
    );
  }

  if (insufficient) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <p className="text-content-muted text-sm mb-4">{t('report:notEnoughConversation')}</p>
        <button
          onClick={() => navigate('/train')}
          className="text-label font-medium text-brand-on transition-colors hover:text-content-primary"
        >
          {t('report:startCall')}
        </button>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="mb-4 rounded-card border border-danger-border bg-danger-surface p-6 text-label text-danger-on">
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
            className="text-label font-medium text-brand-on transition-colors hover:text-content-primary"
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

  // Was `rgba(255,255,255,0.02)` — a white wash that is invisible on the light theme's white card
  // and was the only thing separating these panels from the page there.
  const CARD_CLASS = 'rounded-panel border border-brand-border bg-surface-card/60 p-6';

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
      <div className={CARD_CLASS}>
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <OverallGauge score={report.overallScore} grade={report.grade ?? '?'} />
          <div className="flex-1">
            {report.summary && <p className="mb-4 text-body leading-relaxed text-content-secondary">{report.summary}</p>}
            {typeof report.talkRatio === 'number' && <TalkRatioBar ratio={report.talkRatio} />}
          </div>
        </div>
      </div>

      {/* Pillar chart */}
      <div className={CARD_CLASS}>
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
      <div className={CARD_CLASS}>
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
            <div className="rounded-panel border border-success-border bg-success-surface p-5">
              <p className="mb-2 text-caption font-semibold uppercase tracking-wide text-success-on">{t('report:bestMoment')}</p>
              <blockquote className="mb-2 text-body italic leading-relaxed text-content-secondary">
                "{report.bestMoment.quote}"
              </blockquote>
              <p className="text-caption text-success-on">{report.bestMoment.why}</p>
            </div>
          )}
          {report.worstMoment?.quote && (
            <div className="rounded-panel border border-danger-border bg-danger-surface p-5">
              <p className="mb-2 text-caption font-semibold uppercase tracking-wide text-danger-on">{t('report:worstMoment')}</p>
              <blockquote className="mb-2 text-body italic leading-relaxed text-content-secondary">
                "{report.worstMoment.quote}"
              </blockquote>
              <p className="text-caption text-danger-on">{report.worstMoment.why}</p>
            </div>
          )}
        </div>
      )}

      {/* Top improvements */}
      {(report.topImprovements ?? []).length > 0 && (
      <div className={CARD_CLASS}>
        <h2 className="text-sm font-semibold text-content-primary mb-4">{t('report:topImprovements')}</h2>
        <ol className="space-y-2">
          {(report.topImprovements ?? []).map((item, i) => (
            <li key={i} className="flex gap-3 text-body text-content-secondary">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-pill border border-brand-border bg-brand-surface text-caption font-bold text-brand-on">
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
      <div className="rounded-panel border border-brand-border bg-brand-surface p-6">
        <p className="mb-1 text-caption font-semibold uppercase tracking-wide text-brand-on">{t('report:nextDrill')}</p>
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
