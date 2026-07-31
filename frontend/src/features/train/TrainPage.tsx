import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CallType, Difficulty } from '../../types';
import { useAudioRecorder } from './useAudioRecorder';
import { useCallSession } from './useCallSession';
import type { CallConfig, ResumePayload } from './useCallSession';
import { useBargeIn } from './useBargeIn';
import { useTtsQueue } from './useTtsQueue';
import { useFillerAudio } from './useFillerAudio';
import { useStreamingTurn } from './useStreamingTurn';
import { useOpenerLoading } from './useOpenerLoading';
import { useBargeInController } from './useBargeInController';
import { useRecordButtonHandlers } from './useRecordButtonHandlers';
import { useRealtimeCall } from './realtime/useRealtimeCall';
import { useTenant } from '../../contexts/TenantContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usageApi, campaignApi, aiApi, trainSessionApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { DemoUsagePill } from '../../components/ui';
import { SetupScreen } from './components/SetupScreen';
import { CompletedScreen } from './components/CompletedScreen';
import { ResumeCallBanner } from './components/ResumeCallBanner';
import { ActiveCallScreen, type InputMode } from './components/ActiveCallScreen';

// Map platform language codes → BCP-47 tags for the Web Speech API (rec.lang).
// Bare 2-letter codes are unreliable for non-English recognition.
const SPEECH_LANG: Record<string, string> = {
  en: 'en-US',
  de: 'de-DE',
  ru: 'ru-RU',
  uk: 'uk-UA',
};

export function TrainPage() {
  const { t, i18n } = useTranslation('train');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const locationState = location.state as {
    callType?: CallType;
    difficulty?: Difficulty;
    resume?: ResumePayload;
  } | null;
  const resumePayload = locationState?.resume;
  const campaignId = searchParams.get('campaignId');
  const { isDemo, tenant } = useTenant();
  const [realtimeFallbackNotice, setRealtimeFallbackNotice] = useState<string | null>(null);
  const fallbackReasonRef = useRef<string | null>(null);

  const { data: campaign } = useQuery({
    queryKey: qk.campaign(campaignId!),
    queryFn: () => campaignApi.get(campaignId!),
    enabled: !!campaignId,
  });

  const campaignInitialPersona = campaign
    ? {
        name: 'Alex Morgan',
        title: campaign.context.icp.titles[0] ?? 'VP of Sales',
        company: `${campaign.context.icp.industries[0] ?? 'Prospect'} Co.`,
      }
    : undefined;

  const campaignContext = campaign
    ? {
        productName: campaign.context.productName,
        productDescription: campaign.context.productDescription,
        painPoints: campaign.context.painPoints,
        icp: campaign.context.icp,
        userNotes: campaign.context.userNotes,
      }
    : undefined;

  const {
    session,
    sessionRef,
    error: sessionError,
    configureSession,
    resumeSession,
    endCall,
    reset,
    appendUserTurn,
    appendProspectTurn,
    applyWarmthDelta,
    setProcessing,
    setActive,
    setSessionError,
  } = useCallSession();
  const audioRef = useRef<HTMLAudioElement>(null);
  const realtimeEnabled = tenant?.settings.features?.realtimeTrain === true
    && typeof RTCPeerConnection !== 'undefined'
    && typeof navigator !== 'undefined'
    && !!navigator.mediaDevices?.getUserMedia;
  // Streaming TTS (Phase C): raw PCM over /ai/tts/stream, played via Web Audio. The gateway has its
  // own kill switch and falls back to whole-clip MP3 per response, so this only gates the client path.
  const streamingTtsEnabled = tenant?.settings.features?.streamingTts === true
    && typeof AudioContext !== 'undefined';

  // Input mode: 'auto' = hands-free (barge-in + silence auto-stop, button disabled),
  // 'walkie' = tap to start / tap to stop, 'hold' = push-to-talk.
  const [inputMode, setInputMode] = useState<InputMode>('auto');
  const [isProcessing, setIsProcessing] = useState(false);

  // Fallback live transcription source (used when browser Web Speech is unavailable).
  const transcribeChunk = useCallback(
    (blob: Blob) => aiApi.transcribe(blob, sessionRef.current.language).then((r) => r.text),
    [sessionRef],
  );

  const {
    isRecording,
    isProcessingAudio,
    audioBlob,
    transcriptionResult,
    interimTranscript,
    error: recorderError,
    startRecording,
    stopRecording,
  } = useAudioRecorder({
    lang: SPEECH_LANG[session.language ?? 'en'] ?? 'en-US',
    silenceTimeoutMs: inputMode === 'auto' ? 1200 : null,
    transcribeChunk,
  });

  // Voice is resolved server-side from persona { gender, language } (Cartesia HD UUID or OpenAI
  // marin/cedar). The filler bank is keyed by { language, gender } to timbre-match — regenerate it
  // (gateway/scripts/generate-fillers.ts) whenever the engine/voice per gender changes.
  const ttsQueue = useTtsQueue(audioRef, {
    language: session.language,
    gender: session.persona?.gender,
    personality: session.persona?.personality,
    difficulty: session.difficulty,
    streaming: streamingTtsEnabled,
  });

  const realtime = useRealtimeCall({
    audioRef,
    sessionRef,
    appendUserTurn,
    appendProspectTurn,
    applyWarmthDelta,
    setActive,
    onFatal: () => setRealtimeFallbackNotice(t('session.realtimeConnectionError')),
    uiLanguage: i18n.language,
  });

  // Filler audio (Phase 2 C1): preload only for HTTP-mode calls — realtime never runs the
  // streaming-turn pipeline, so fillers would be dead weight there. Keyed by { language, gender };
  // the warmth level is passed per turn to nextFillerUrl (see useStreamingTurn).
  const fillers = useFillerAudio({
    enabled:
      (session.state === 'active' || session.state === 'processing') && !realtime.isRealtimeActive,
    language: session.language,
    gender: session.persona?.gender,
  });

  const mutations = { appendUserTurn, appendProspectTurn, setProcessing, setActive, setSessionError };
  const { submitStreamingTurn, playPrerecordedOpener, streamingContent, abortCurrentTurn } = useStreamingTurn(
    sessionRef,
    mutations,
    ttsQueue,
    fillers.nextFillerUrl,
  );

  const { openerLoading, startOpenerLoading, armWatchdog, stopOpenerLoading } = useOpenerLoading(
    ttsQueue.isPlaying,
  );

  // Barge-in activations per call (Phase 2 D2) — reported in the completion usage event so RMS
  // threshold tuning can run on real activation data instead of anecdotes.
  const bargeInCountRef = useRef(0);

  const handleBargeIn = useCallback(() => {
    // Ignore if user is already recording — re-triggering would reset the in-progress
    // transcription and discard partials.
    if (isRecording) return;
    bargeInCountRef.current += 1;
    abortCurrentTurn();
    void startRecording();
  }, [isRecording, abortCurrentTurn, startRecording]);

  const bargeIn = useBargeIn(handleBargeIn);

  const queryClient = useQueryClient();
  const { data: usageSummary } = useQuery({
    queryKey: qk.usageSummary,
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  const callsUsedToday = (usageSummary?.today as { calls_completed?: number } | null)?.calls_completed ?? 0;
  const demoCallLimit = tenant?.demoLimits?.callsPerDay ?? 2;

  // Unfinished call draft (persisted live, per phrase) — surfaced as a resume banner on setup.
  const showResumeQuery = (session.state === 'idle' || session.state === 'setup') && !resumePayload;
  const { data: activeDraft } = useQuery({
    queryKey: qk.trainActiveSession,
    queryFn: () => trainSessionApi.getActiveSession(),
    enabled: showResumeQuery,
  });
  const draft = activeDraft?.session ?? null;

  // Resume an unfinished draft: navigate with a resume payload so the existing resume effect
  // (and campaign-context gating) picks it up — same path as the report's "Practice now".
  const handleResumeDraft = () => {
    if (!draft) return;
    const path = draft.campaignId ? `/train?campaignId=${draft.campaignId}` : '/train';
    navigate(path, {
      state: {
        resume: {
          callType: draft.callType,
          persona: draft.persona,
          difficulty: draft.difficulty,
          language: draft.language,
          transcript: draft.transcript,
          warmthScore: draft.warmthScore,
          campaignId: draft.campaignId ?? undefined,
        } satisfies ResumePayload,
      },
    });
  };

  const handleDiscardDraft = async () => {
    await trainSessionApi.completeSession().catch(() => {});
    void queryClient.invalidateQueries({ queryKey: qk.trainActiveSession });
  };

  const handleSubmitTurn = async (blob: Blob, preTranscript?: string | null) => {
    bargeIn.stopMonitoring();
    setIsProcessing(true);
    try {
      await submitStreamingTurn(blob, preTranscript);
    } catch {
      // error shown via sessionError
    } finally {
      setIsProcessing(false);
    }
    // Barge-in re-arms via the controller once the prospect's TTS finishes.
  };

  // When the recorder yields a blob, submit it as the user's turn.
  useEffect(() => {
    if (audioBlob && session.state === 'active') {
      void handleSubmitTurn(audioBlob, transcriptionResult);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioBlob]);

  // Persist the call after every phrase (rep + prospect both push to transcript) so an
  // interrupted call can be resumed with full context. Fire-and-forget; never blocks the UI.
  useEffect(() => {
    const s = sessionRef.current;
    if (s.state !== 'active' && s.state !== 'processing') return;
    if (!s.persona || s.transcript.length === 0) return;
    void trainSessionApi
      .saveSession({
        callType: s.callType ?? 'cold_call',
        persona: s.persona,
        language: s.language,
        difficulty: s.difficulty,
        transcript: s.transcript,
        warmthScore: s.warmthScore,
        turnIndex: s.turnIndex,
        campaignId: s.campaignId,
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.transcript]);

  // Arm/disarm hands-free barge-in based on the current call/recording state.
  useBargeInController({
    inputMode: realtime.isRealtimeActive ? 'hold' : inputMode,
    sessionState: session.state,
    isRecording,
    isProcessing,
    isPlaying: ttsQueue.isPlaying,
    bargeIn,
  });

  const { onPointerDown, onPointerUp } = useRecordButtonHandlers({
    inputMode,
    isRecording,
    bargeIn,
    startRecording,
    stopRecording,
  });

  const handleEndCall = () => {
    // Tear down all live audio so the user can't be pulled back into the call.
    bargeIn.stopMonitoring();
    abortCurrentTurn();
    if (isRecording) stopRecording();
    ttsQueue.reset();
    const realtimeUsage = realtime.hasRealtimeSession ? realtime.stop() : undefined;
    const bargeInCount = bargeInCountRef.current;
    const completionUsage = realtimeUsage
      ? { ...realtimeUsage, ...(bargeInCount > 0 ? { bargeInCount } : {}) }
      : fallbackReasonRef.current || bargeInCount > 0
        ? {
            mode: 'http' as const,
            ...(fallbackReasonRef.current ? { fallbackReason: fallbackReasonRef.current } : {}),
            ...(bargeInCount > 0 ? { bargeInCount } : {}),
          }
        : undefined;
    stopOpenerLoading();
    endCall();
    // Finalize the persisted draft so it no longer surfaces as resumable.
    void trainSessionApi.completeSession(completionUsage).catch(() => {});
    void queryClient.invalidateQueries({ queryKey: qk.usageSummary });
    void queryClient.invalidateQueries({ queryKey: qk.trainActiveSession });
  };

  const hasRepTurns = session.transcript.some(
    (turn) => turn.role === 'rep' && turn.content.trim().length > 0,
  );

  const handleGoToReport = () => {
    // Safety net: CompletedScreen already hides the CTA when the rep never spoke, so we never
    // navigate into a guaranteed "not enough conversation" report.
    if (!hasRepTurns) return;
    navigate('/report', {
      state: {
        session: {
          callType: session.callType,
          transcript: session.transcript,
          warmthFinal: session.warmthScore,
          startedAt: session.startedAt,
          campaignId: session.campaignId ?? campaignId ?? undefined,
          persona: session.persona,
          difficulty: session.difficulty,
          language: session.language,
          campaignContext: session.campaignContext,
        },
      },
    });
  };

  const handleStart = async (config: CallConfig) => {
    setIsProcessing(true);
    setRealtimeFallbackNotice(null);
    fallbackReasonRef.current = null;
    bargeInCountRef.current = 0;
    let usedRealtime = false;
    try {
      configureSession(config);
      if (realtimeEnabled) {
        try {
          await realtime.start(config);
          usedRealtime = true;
          return;
        } catch (error) {
          const reason = (error instanceof Error ? error.message : String(error)).slice(0, 300);
          fallbackReasonRef.current = reason;
          console.warn('[train] realtime fallback:', reason);
          realtime.stop();
          setRealtimeFallbackNotice(t('session.realtimeFallback'));
        }
      }
      startOpenerLoading();
      await playPrerecordedOpener(config);
    } catch {
      // error shown via sessionError
      stopOpenerLoading();
    } finally {
      setIsProcessing(false);
      // Safety net: if TTS never yields audio, don't leave the loader spinning.
      if (!usedRealtime) armWatchdog();
    }
  };

  // Resume from a report's "Practice now": seed the prior transcript and jump straight into an
  // active call. Gated on the campaign query so campaignContext is ready when resuming a
  // campaign-based call. Runs once — resumeSession flips state off 'idle'.
  useEffect(() => {
    if (!resumePayload || session.state !== 'idle') return;
    if (resumePayload.campaignId && !campaign) return;
    resumeSession(resumePayload, campaignContext);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumePayload, session.state, campaign]);

  if (session.state === 'idle' && resumePayload) {
    // Brief gap while the resume effect runs (or campaign context loads).
    return null;
  }

  if (session.state === 'idle' || session.state === 'setup') {
    return (
      <>
        {isDemo && (
          <div className="max-w-2xl mx-auto px-4 pt-4">
            <DemoUsagePill
              used={callsUsedToday}
              limit={demoCallLimit}
              label={t('demoUsage', { used: callsUsedToday, limit: demoCallLimit })}
            />
          </div>
        )}
        {draft && (
          <div className="max-w-2xl mx-auto px-4 pt-4">
            <ResumeCallBanner
              callTypeLabel={t(`callTypes.${draft.callType}`, {
                defaultValue: draft.callType.replace(/_/g, ' '),
              })}
              turnCount={draft.transcript.length}
              onResume={handleResumeDraft}
              onDiscard={handleDiscardDraft}
            />
          </div>
        )}
        <SetupScreen
          initialPersona={campaignInitialPersona}
          initialCallType={locationState?.callType}
          initialDifficulty={locationState?.difficulty}
          campaignName={campaign?.name}
          campaignContext={campaignContext}
          campaignId={campaignId ?? undefined}
          onStart={handleStart}
        />
      </>
    );
  }

  if (session.state === 'completed') {
    return (
      <CompletedScreen
        turnCount={session.transcript.length}
        warmthScore={session.warmthScore}
        onNewCall={reset}
        onViewReport={handleGoToReport}
        canViewReport={hasRepTurns}
      />
    );
  }

  // Active / processing call. openerLoading keeps the loader up through the gap between the
  // opener text finishing and its TTS audio actually playing.
  const hideOpenerText = openerLoading && !ttsQueue.isPlaying;
  const isProcessingState = realtime.isRealtimeActive
    ? false
    : session.state === 'processing' || isProcessing || isProcessingAudio || hideOpenerText;
  const callTypeLabel = session.callType
    ? t(`callTypes.${session.callType}`, { defaultValue: session.callType.replace(/_/g, ' ') })
    : '';

  return (
    <ActiveCallScreen
      persona={session.persona}
      callTypeLabel={callTypeLabel}
      warmthScore={session.warmthScore}
      transcript={session.transcript}
      streamingContent={realtime.isRealtimeActive ? realtime.streamingContent : streamingContent}
      interimTranscript={interimTranscript}
      isRecording={isRecording}
      hideOpenerText={hideOpenerText}
      isProcessingState={isProcessingState}
      inputMode={realtime.isRealtimeActive ? 'auto' : inputMode}
      setInputMode={setInputMode}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      errorMessage={realtimeFallbackNotice ?? sessionError ?? recorderError}
      onEndCall={handleEndCall}
      audioRef={audioRef}
      connectionMode={realtime.isRealtimeActive ? 'realtime' : 'http'}
      speaking={realtime.speaking}
      hints={realtime.hints}
      hintsEnabled={realtime.hintsEnabled}
      onToggleHints={() => realtime.setHintsEnabled((enabled) => !enabled)}
      isResumed={!!resumePayload}
      handsFreeOnly={realtime.isRealtimeActive}
    />
  );
}
