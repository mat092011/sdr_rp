import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CallType, Difficulty } from '../../types';
import { useAudioRecorder } from './useAudioRecorder';
import { useSttStream } from './recording/useSttStream';
import { buildSttKeyterms } from './sttKeyterms';
import { useCallSession } from './useCallSession';
import type { CallConfig, ResumePayload } from './useCallSession';
import { useBargeIn } from './useBargeIn';
import { useTtsQueue } from './useTtsQueue';
import { useFillerAudio } from './useFillerAudio';
import { useStreamingTurn } from './useStreamingTurn';
import { useOpenerLoading } from './useOpenerLoading';
import { useBargeInController } from './useBargeInController';
import { useCallHeartbeat } from './useCallHeartbeat';
import { useConnectionState } from './useConnectionState';
import { useReleaseOnUnload } from './useReleaseOnUnload';
import { useIdleCallLifecycle, type IdleLifecycleConfig } from './useIdleCallLifecycle';
import { useRealtimeCall } from './realtime/useRealtimeCall';
import { useTenant } from '../../contexts/TenantContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usageApi, campaignApi, aiApi, trainSessionApi, userApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { STATIC_QUERY } from '../../api/queryDefaults';
import { DemoUsagePill } from '../../components/ui';
import { useDemoQuota } from '../../hooks/useDemoQuota';
import { capture } from '../../lib/analytics';
import { SetupScreen } from './components/SetupScreen';
import { CompletedScreen } from './components/CompletedScreen';
import { AbandonedCallBanner } from './components/AbandonedCallBanner';
import { ActiveCallScreen } from './components/ActiveCallScreen';

// The two unions as values, so a URL parameter can be validated against them.
// Kept here rather than in types/index.ts because this is the only caller.
const CALL_TYPES: CallType[] = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation'];
const DIFFICULTIES: Difficulty[] = [1, 2, 3];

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
  const { t: tDemo } = useTranslation('demo');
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

  // The demo funnel's prepared scenario. Query parameters rather than router state
  // because the link is followed straight after an email round-trip, where a
  // refresh is entirely plausible and state does not survive one. Validated against
  // the unions, so a hand-edited URL cannot put an unknown call type into a call.
  const isDemoScenario = searchParams.get('demo') === '1';
  const paramCallType = CALL_TYPES.find((c) => c === searchParams.get('callType'));
  const paramDifficulty = DIFFICULTIES.find((d) => String(d) === searchParams.get('difficulty'));
  const { isDemo, tenant } = useTenant();
  const [realtimeFallbackNotice, setRealtimeFallbackNotice] = useState<string | null>(null);
  const fallbackReasonRef = useRef<string | null>(null);
  // Idle thresholds + the prospect's check-in / sign-off lines, granted by the call reservation
  // (Phase E). Null until a call has started, or when the reservation failed.
  const [idleConfig, setIdleConfig] = useState<IdleLifecycleConfig | null>(null);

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
    applyReservation,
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
  // Only for the rep's own company name, which rides the call as an STT keyterm. `STATIC_QUERY` and
  // the shared `qk.me` key mean this is served from the cache the profile page already filled.
  const { data: profile } = useQuery({ queryKey: qk.me, queryFn: userApi.getMe, ...STATIC_QUERY });
  const realtimeEnabled = tenant?.settings.features?.realtimeTrain === true
    && typeof RTCPeerConnection !== 'undefined'
    && typeof navigator !== 'undefined'
    && !!navigator.mediaDevices?.getUserMedia;
  // Streaming TTS (Phase C): raw PCM over /ai/tts/stream, played via Web Audio. The gateway has its
  // own kill switch and falls back to whole-clip MP3 per response, so this only gates the client path.
  const streamingTtsEnabled = tenant?.settings.features?.streamingTts === true
    && typeof AudioContext !== 'undefined';
  // Streaming STT (C6a): mic audio to the gateway over a WebSocket, transcript events back, so
  // transcription overlaps speech. On for every tenant — AI_STT_STREAMING_ENABLED on the gateway is
  // the switch, and the tenant flag is an opt-out for a tenant that must stay on the batch path.
  // The gateway refuses the socket when streaming is off server-side and the hook stops retrying,
  // so an environment with the kill switch down keeps today's MediaRecorder → /ai/transcribe path.
  const streamingSttEnabled = !!tenant
    && tenant.settings.features?.streamingStt !== false
    && typeof WebSocket !== 'undefined';

  // Hands-free is the only mode (roadmap `D3·mode`): a phone call has one way to talk into it.
  // `walkie` and `hold` — and the switcher, and `HoldToRecordButton` — went with that decision on
  // 2026-09-06; `ActiveCallScreen`'s header records what it costs to ship it ahead of `C6c`.
  const [isProcessing, setIsProcessing] = useState(false);
  // The rep's own mic switch, which is a control this screen never had. It has to live here rather
  // than inside either lane, because both lanes hold a microphone and only one of them is running.
  const [muted, setMuted] = useState(false);

  // Fallback live transcription source (used when browser Web Speech is unavailable).
  const transcribeChunk = useCallback(
    (blob: Blob) => aiApi.transcribe(blob, sessionRef.current.language).then((r) => r.text),
    [sessionRef],
  );

  // C6c — the proper nouns a general recogniser mangles are all known before the rep opens their
  // mouth: who they are calling, what they are selling, and who they are calling from. See
  // buildSttKeyterms for what each one cost when it was missing.
  const sttKeyterms = useMemo(
    () =>
      buildSttKeyterms({
        personaName: session.persona?.name,
        personaTitle: session.persona?.title,
        personaCompany: session.persona?.company,
        productName: session.campaignContext?.productName,
        sellerCompany: profile?.companyName,
      }),
    [session.persona, session.campaignContext, profile?.companyName],
  );

  // The uplink draws the live transcript, so its interims need the recorder's setter — which does not
  // exist yet at this line. Forward through a ref, the same hop `useBargeIn` makes for its callback.
  const uplinkInterimRef = useRef<(settled: string, pending: string) => void>(() => {});
  const handleUplinkInterim = useCallback(
    (settled: string, pending: string) => uplinkInterimRef.current(settled, pending),
    [],
  );

  const sttStream = useSttStream({
    enabled: streamingSttEnabled,
    keyterms: sttKeyterms,
    onInterim: handleUplinkInterim,
  });

  const {
    isRecording,
    isProcessingAudio,
    audioBlob,
    transcriptionResult,
    interimTranscript,
    error: recorderError,
    armRecording,
    commitRecording,
    disarmRecording,
    stopRecording,
    releaseMic,
    setMicMuted,
    reportUplinkInterim,
  } = useAudioRecorder({
    lang: SPEECH_LANG[session.language ?? 'en'] ?? 'en-US',
    // Was `inputMode === 'auto' ? 1200 : null`. With hands-free the only mode the ternary had one
    // reachable branch; the 1200 ms itself is `C6c`'s to replace with provider-side endpointing.
    silenceTimeoutMs: 1200,
    transcribeChunk,
    sttStream,
    sttLanguage: session.language,
  });
  // Closes the loop opened above `useSttStream`.
  uplinkInterimRef.current = reportUplinkInterim;

  // Voice is resolved server-side from persona { gender, language } (Cartesia HD UUID or OpenAI
  // marin/cedar). The filler bank is keyed by { language, gender } to timbre-match — regenerate it
  // (gateway/scripts/generate-fillers.ts) whenever the engine/voice per gender changes.
  const ttsQueue = useTtsQueue(audioRef, {
    language: session.language,
    gender: session.persona?.gender,
    personality: session.persona?.personality,
    difficulty: session.difficulty,
    streaming: streamingTtsEnabled,
    callSessionId: session.callSessionId,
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
    callSessionId: session.callSessionId,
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
    // Commit, not start: the capture has been running since the turn became the rep's, so the words
    // that took barge-in six frames to recognise are already recorded.
    commitRecording();
  }, [isRecording, abortCurrentTurn, commitRecording]);

  const bargeIn = useBargeIn(handleBargeIn);

  const queryClient = useQueryClient();
  const { data: usageSummary } = useQuery({
    queryKey: qk.usageSummary,
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  const dailyCallsUsed = (usageSummary?.today as { calls_completed?: number } | null)?.calls_completed ?? 0;
  // On the self-serve demo tenant the per-day tenant numbers above are about
  // everybody and measured against an abuse ceiling; the cap a user actually
  // feels is per user and for life. Null on every other tenant, so the daily
  // figures stand unchanged there.
  const lifetimeCalls = useDemoQuota('calls');
  const callsUsedToday = lifetimeCalls?.used ?? dailyCallsUsed;
  const demoCallLimit = lifetimeCalls?.limit ?? tenant?.demoLimits?.callsPerDay ?? 2;

  // The call the rep never finished — the tab closed, or the connection went. The gateway only
  // returns one whose transcript has something coachable in it.
  const showAbandonedQuery = (session.state === 'idle' || session.state === 'setup') && !resumePayload;
  const { data: abandonedDraft } = useQuery({
    queryKey: qk.trainAbandonedSession,
    queryFn: () => trainSessionApi.getAbandonedSession(),
    enabled: showAbandonedQuery,
  });
  const draft = abandonedDraft?.session ?? null;
  const [isReportingDraft, setIsReportingDraft] = useState(false);

  /**
   * Build the coach report the rep never got. There is no "resume": you cannot pick a phone call
   * back up after the other side has gone. What the transcript can still do is be graded, so this
   * hands the draft to the same report screen End Call would have led to.
   */
  const handleReportDraft = async () => {
    if (!draft) return;
    setIsReportingDraft(true);
    // Close the draft first, exactly as finishCall does before the normal report: the report is
    // persisted by /ai/coach into call_reports, so it does not depend on this row surviving.
    await trainSessionApi.completeSession().catch(() => {});
    void queryClient.invalidateQueries({ queryKey: qk.trainAbandonedSession });
    navigate('/report', {
      state: {
        session: {
          callType: draft.callType,
          transcript: draft.transcript,
          warmthFinal: draft.warmthScore,
          startedAt: null,
          // The call is over, so its length is what the row recorded, not time since it began.
          durationSeconds: Math.max(
            1,
            Math.round((Date.parse(draft.updatedAt) - Date.parse(draft.startedAt)) / 1000),
          ),
          campaignId: draft.campaignId ?? undefined,
          persona: draft.persona,
          difficulty: draft.difficulty,
          language: draft.language,
        },
      },
    });
  };

  const handleDiscardDraft = async () => {
    await trainSessionApi.completeSession().catch(() => {});
    void queryClient.invalidateQueries({ queryKey: qk.trainAbandonedSession });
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

  // Keep the reserved HD-audio channel alive while the call runs (Phase E).
  const heartbeatFailures = useCallHeartbeat(session.callSessionId, session.state);

  /**
   * What the phone shows (§2.4 item 5). Every input already existed and was being thrown away — see
   * `connectionState.ts`.
   *
   * `starting` is the opener gap specifically, not `state === 'processing'`: the prospect thinking
   * about their reply is a live call, and painting it "connecting" would make every turn look like
   * a reconnection.
   *
   * `turnFailed` reads the same string the error line does. A recorder or turn error means the last
   * thing the rep said did not get through, which is a degraded call however healthy the socket is.
   */
  const connection = useConnectionState({
    starting: openerLoading,
    heartbeatFailures,
    realtime: realtime.realtimePhase,
    turnFailed: !!(sessionError ?? recorderError),
  });
  // Hand the channel back the moment the tab goes, instead of holding it for the full TTL — and
  // emit the completion event that closing a tab has never produced (E10).
  useReleaseOnUnload(session.callSessionId, session.state);

  // Arm/disarm hands-free barge-in based on the current call/recording state.
  useBargeInController({
    handsFree: !realtime.isRealtimeActive,
    sessionState: session.state,
    isRecording,
    // `isProcessingAudio` covers the gap between `recorder.stop()` and the blob existing. Without it
    // the screen looks idle for those milliseconds and this controller re-arms into a capture that
    // still owes us the turn.
    isProcessing: isProcessing || isProcessingAudio,
    isPlaying: ttsQueue.isPlaying,
    muted,
    bargeIn,
    armRecording,
    disarmRecording,
  });

  /**
   * One switch, two lanes, and it has to write to both: the HTTP lane holds its microphone in
   * `useAudioRecorder` and Realtime holds a different one on the peer connection, so a mute applied
   * to only the running lane would come back off when the call fell back mid-session. Both calls are
   * idempotent and cost nothing on the lane that is idle.
   */
  const toggleMute = useCallback(() => {
    setMuted((on) => {
      const next = !on;
      setMicMuted(next);
      realtime.setMuted(next);
      return next;
    });
  }, [setMicMuted, realtime]);

  const finishCall = useCallback(
    (options?: { abandoned?: boolean }) => {
      // Tear down all live audio so the user can't be pulled back into the call.
      bargeIn.stopMonitoring();
      abortCurrentTurn();
      if (isRecording) stopRecording();
      // An armed-but-uncommitted capture has no turn behind it and `stopRecording` leaves it alone.
      disarmRecording();
      // The mic is held for the whole call so a turn never starts before the track is live; the call
      // ending is the one moment it should go back.
      releaseMic();
      // And the switch is released with it. Mute is a state of *this* call — carrying it into the
      // next one would open a call whose mic is off, with nothing on the setup screen to say so.
      setMuted(false);
      setMicMuted(false);
      realtime.setMuted(false);
      ttsQueue.reset();
      const realtimeUsage = realtime.hasRealtimeSession ? realtime.stop() : undefined;
      const bargeInCount = bargeInCountRef.current;
      const abandoned = options?.abandoned ? { abandoned: true } : {};
      const completionUsage = realtimeUsage
        ? { ...realtimeUsage, ...(bargeInCount > 0 ? { bargeInCount } : {}), ...abandoned }
        : fallbackReasonRef.current || bargeInCount > 0 || options?.abandoned
          ? {
              mode: 'http' as const,
              ...(fallbackReasonRef.current ? { fallbackReason: fallbackReasonRef.current } : {}),
              ...(bargeInCount > 0 ? { bargeInCount } : {}),
              ...abandoned,
            }
          : undefined;
      stopOpenerLoading();
      setIdleConfig(null);
      endCall();
      // Finalize the persisted draft so it no longer surfaces as resumable — and, since Phase E, so the
      // reserved HD-audio channel is released immediately instead of waiting out its TTL.
      void trainSessionApi.completeSession(completionUsage).catch(() => {});
      void queryClient.invalidateQueries({ queryKey: qk.usageSummary });
      // The self-serve demo's lifetime counter is a different number from the
      // daily one above, and the pill reads it whenever the tenant is that demo.
      void queryClient.invalidateQueries({ queryKey: qk.demoQuota });
      void queryClient.invalidateQueries({ queryKey: qk.trainAbandonedSession });
    },
    [bargeIn, abortCurrentTurn, isRecording, stopRecording, disarmRecording, releaseMic, setMicMuted, ttsQueue, realtime, stopOpenerLoading, endCall, queryClient],
  );

  const handleEndCall = () => finishCall();

  // ── Idle lifecycle (Phase E) ──────────────────────────────────────────────────────────────────
  // The sign-off has to be *heard* before the call ends, so the hangup waits for the queue to drain
  // rather than tearing the audio down in the same tick that enqueued it.
  const hangupPendingRef = useRef(false);
  const signOffPlayedRef = useRef(false);

  const speakAsProspect = useCallback(
    (text: string) => {
      appendProspectTurn(text, 0);
      ttsQueue.enqueue(text);
    },
    [appendProspectTurn, ttsQueue],
  );

  useIdleCallLifecycle({
    config: idleConfig,
    // Realtime runs its own silence handling inside the model's instructions, and holds no HD channel.
    // `processing` is excluded on purpose (E7): STT + LLM time is not rep silence, and counting it hit
    // long utterances twice — once for the speaking, once for transcribing them.
    active: session.state === 'active' && !realtime.isRealtimeActive,
    // An open mic holds the clock; prospect audio only defers the deadline. See the hook's header.
    repSpeaking: isRecording,
    prospectSpeaking: ttsQueue.isPlaying,
    onNudge: speakAsProspect,
    onHangup: useCallback(
      (text: string) => {
        hangupPendingRef.current = true;
        signOffPlayedRef.current = false;
        speakAsProspect(text);
        // Safety net: if the sign-off never produces audio (TTS error), end the call anyway rather than
        // leaving an abandoned call — and its channel — open forever.
        setTimeout(() => {
          if (hangupPendingRef.current) {
            hangupPendingRef.current = false;
            finishCall({ abandoned: true });
          }
        }, 15_000);
      },
      [speakAsProspect, finishCall],
    ),
  });

  useEffect(() => {
    if (!hangupPendingRef.current) return;
    if (ttsQueue.isPlaying) {
      signOffPlayedRef.current = true;
      return;
    }
    if (!signOffPlayedRef.current) return;
    hangupPendingRef.current = false;
    finishCall({ abandoned: true });
  }, [ttsQueue.isPlaying, finishCall]);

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

  // Reserve an HD-audio channel and pin the call's TTS engine (Phase E). Runs before any audio is
  // produced — the opener already consumes the channel. A failed reservation is not fatal: the call falls
  // back to the pre-Phase-E behaviour (globally configured engine, no idle lifecycle) rather than refusing
  // to start.
  const reserveCall = useCallback(
    async (
      config: Pick<CallConfig, 'callType' | 'persona' | 'language' | 'difficulty' | 'campaignId'>,
      mode: 'http' | 'realtime',
    ) => {
      try {
        const reservation = await trainSessionApi.startSession({
          callType: config.callType,
          persona: config.persona,
          language: config.language,
          difficulty: config.difficulty,
          campaignId: config.campaignId,
          mode,
        });
        applyReservation({
          callSessionId: reservation.callSessionId,
          audioTier: reservation.audioTier,
        });
        // Realtime handles its own silence in-model, so the idle lifecycle stays off there.
        if (mode === 'http') setIdleConfig(reservation.idle);
        return reservation;
      } catch (error) {
        console.warn('[train] call-session reservation failed:', error);
        return null;
      }
    },
    [applyReservation],
  );

  const handleStart = async (config: CallConfig) => {
    // The last step of the demo funnel. Fired here rather than on the reservation
    // response, so the gap to `demo_scenario_opened` reads as "reached Train and
    // never pressed start" rather than being confounded by a failed reservation.
    if (isDemoScenario) {
      capture('demo_test_started', {
        locale: i18n.language,
        call_type: config.callType,
        difficulty: config.difficulty,
      });
    }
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
          await reserveCall(config, 'realtime');
          return;
        } catch (error) {
          const reason = (error instanceof Error ? error.message : String(error)).slice(0, 300);
          fallbackReasonRef.current = reason;
          console.warn('[train] realtime fallback:', reason);
          realtime.stop();
          setRealtimeFallbackNotice(t('session.realtimeFallback'));
        }
      }
      const reservation = await reserveCall(config, 'http');
      startOpenerLoading();
      await playPrerecordedOpener(config, reservation?.callSessionId);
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
    // A resumed call is a new call as far as the channel registry is concerned — it speaks, so it needs
    // its own reservation and engine pin.
    void reserveCall(resumePayload, 'http');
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
            <AbandonedCallBanner
              callTypeLabel={t(`callTypes.${draft.callType}`, {
                defaultValue: draft.callType.replace(/_/g, ' '),
              })}
              turnCount={draft.transcript.length}
              isReporting={isReportingDraft}
              onReport={handleReportDraft}
              onDiscard={handleDiscardDraft}
            />
          </div>
        )}
        {/* The demo funnel lands here with the scenario already chosen. It stops at
            the setup screen rather than starting the call outright: the opener is
            audio, and browser autoplay policy needs a user gesture — an auto-started
            call would strand the visitor on a silent loader, and fire a microphone
            prompt with no context. One press is the shortest honest path. */}
        {isDemoScenario && (
          <div className="max-w-2xl mx-auto px-4 pt-4">
            <p className="text-label text-content-secondary">{tDemo('scenarioBanner')}</p>
          </div>
        )}
        <SetupScreen
          initialPersona={campaignInitialPersona}
          // Router state still wins: it is set by "Practice now" on a report, which
          // is a more specific intent than a link's default.
          initialCallType={locationState?.callType ?? paramCallType}
          initialDifficulty={locationState?.difficulty ?? paramDifficulty}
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
        persona={session.persona}
        startedAt={session.startedAt}
        endedAt={session.endedAt ?? Date.now()}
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
      startedAt={session.startedAt}
      connection={connection}
      transcript={session.transcript}
      streamingContent={realtime.isRealtimeActive ? realtime.streamingContent : streamingContent}
      interimTranscript={interimTranscript}
      isRecording={isRecording}
      hideOpenerText={hideOpenerText}
      isProcessingState={isProcessingState}
      muted={muted}
      onToggleMute={toggleMute}
      errorMessage={realtimeFallbackNotice ?? sessionError ?? recorderError}
      onEndCall={handleEndCall}
      audioRef={audioRef}
      connectionMode={realtime.isRealtimeActive ? 'realtime' : 'http'}
      speaking={realtime.speaking}
      hints={realtime.hints}
      hintsEnabled={realtime.hintsEnabled}
      onToggleHints={() => realtime.setHintsEnabled((enabled) => !enabled)}
      isResumed={!!resumePayload}
    />
  );
}
