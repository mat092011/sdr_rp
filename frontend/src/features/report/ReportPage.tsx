import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { aiApi, reportsApi, trainSessionApi, GatewayError } from '../../api/gateway';
import type { CallReport, CoachingReport, TranscriptTurn, CallType, Difficulty, Personality, CampaignContext } from '../../types';
import { ScoreBar } from './components/ScoreBar';
import { OverallGauge } from './components/OverallGauge';
import { TalkRatioBar } from './components/TalkRatioBar';
import { TranscriptView } from './components/TranscriptView';
import { Button, PageHeader, Spinner } from '../../components/ui';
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
        <Button variant="secondary" size="sm" onClick={() => navigate('/train')}>
          {t('report:startCall')}
        </Button>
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
        <Button variant="secondary" size="sm" onClick={() => navigate('/train')}>
          {t('report:startCall')}
        </Button>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div role="alert" className="mb-4 rounded-card border border-danger-border bg-danger-surface p-6 text-label text-danger-on">
          {error ?? t('report:reportUnavailable')}
        </div>
        <div className="flex items-center justify-center gap-4">
          <Button size="sm" onClick={loadReport}>
            {t('common:actions.retry')}
          </Button>
          <Button variant="quiet" size="sm" onClick={() => navigate('/train')}>
            {t('report:backToTraining')}
          </Button>
        </div>
      </div>
    );
  }

  const pillars = Object.entries(report.pillars).map(([key, data]) => ({
    key,
    label: t(`report:pillars.${key}`, { defaultValue: key }),
    data,
  }));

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
  const CARD_CLASS = 'rounded-panel border border-brand-border bg-surface-card/60 p-5 sm:p-6';

  return (
    <div className="mx-auto w-[min(56rem,92%)] space-y-6 py-8">
      <PageHeader
        title={t('report:title')}
        description={
          callTypeLabel
            ? `${callTypeLabel} · ${t('report:history.turns', { count: transcript.length })}`
            : t('report:history.turns', { count: transcript.length })
        }
        actions={
          <Button variant="secondary" size="sm" onClick={() => navigate('/train')}>
            {t('report:newCall')}
          </Button>
        }
      />

      {/* Overview card */}
      <section className={CARD_CLASS} aria-label={t('report:overallScore')}>
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
          <OverallGauge score={report.overallScore} grade={report.grade ?? '?'} />
          <div className="w-full flex-1">
            {report.summary && <p className="mb-5 max-w-[65ch] text-body leading-relaxed text-content-primary">{report.summary}</p>}
            {typeof report.talkRatio === 'number' && <TalkRatioBar ratio={report.talkRatio} />}
          </div>
        </div>
      </section>

      {/* Pillars. There used to be a bar chart of the same five scores directly above this list — the
          same numbers twice in a row, the first time without the feedback that makes them usable, in
          a hard-coded five-colour palette that meant nothing and ignored the theme. The chart also
          drew empty until its entrance animation ran. This list carries the score, the length and
          the reason, and it is the one that stays. */}
      <section className={CARD_CLASS}>
        <h2 className="mb-5 text-label font-semibold text-content-primary">{t('report:pillarBreakdown')}</h2>
        <div className="space-y-5">
          {pillars.map((p, index) => (
            <ScoreBar key={p.key} label={p.label} score={p.data.score} feedback={p.data.feedback} order={index} />
          ))}
        </div>
      </section>

      {/* Best / worst moments. Headed in sentence case, not as tracked capitals over the quote: the
          label is a heading, and a heading does not need to look like a kicker to be read as one. */}
      {(report.bestMoment?.quote || report.worstMoment?.quote) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {report.bestMoment?.quote && (
            <section className="rounded-panel border border-success-border bg-success-surface p-5">
              <h2 className="mb-2 text-label font-semibold text-success-on">{t('report:bestMoment')}</h2>
              <blockquote className="mb-2 text-body leading-relaxed text-content-primary">
                {t('report:quote', { text: report.bestMoment.quote })}
              </blockquote>
              <p className="text-caption leading-relaxed text-success-on">{report.bestMoment.why}</p>
            </section>
          )}
          {report.worstMoment?.quote && (
            <section className="rounded-panel border border-danger-border bg-danger-surface p-5">
              <h2 className="mb-2 text-label font-semibold text-danger-on">{t('report:worstMoment')}</h2>
              <blockquote className="mb-2 text-body leading-relaxed text-content-primary">
                {t('report:quote', { text: report.worstMoment.quote })}
              </blockquote>
              <p className="text-caption leading-relaxed text-danger-on">{report.worstMoment.why}</p>
            </section>
          )}
        </div>
      )}

      {/* Top improvements */}
      {(report.topImprovements ?? []).length > 0 && (
        <section className={CARD_CLASS}>
          <h2 className="mb-4 text-label font-semibold text-content-primary">{t('report:topImprovements')}</h2>
          <ol className="space-y-3">
            {(report.topImprovements ?? []).map((item, i) => (
              <li key={i} className="flex gap-3 text-body text-content-secondary">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-pill border border-brand-border bg-brand-surface text-caption font-bold text-brand-on tabular-nums">
                  {i + 1}
                </span>
                <span className="pt-0.5">{item}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Next drill — the report's one forward action, so it gets the page's only primary button. */}
      {report.nextDrill?.name && (
        <section className="flex flex-col gap-4 rounded-panel border border-brand-border bg-brand-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <h2 className="text-caption font-medium text-brand-on">{t('report:nextDrill')}</h2>
            <p className="mt-1 text-body font-semibold text-content-primary">{report.nextDrill.name}</p>
            <p className="mt-0.5 max-w-[60ch] text-label text-content-secondary">{report.nextDrill.description}</p>
          </div>
          <Button onClick={handlePracticeFromWorst}>{t('report:practiceNow')}</Button>
        </section>
      )}

      {/* Full transcript */}
      <TranscriptView transcript={transcript} />
    </div>
  );
}
