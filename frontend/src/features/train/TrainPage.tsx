import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CallType, Difficulty } from '../../types';
import { useAudioRecorder } from './useAudioRecorder';
import { useCallSession } from './useCallSession';
import type { CallConfig } from './useCallSession';
import { useBargeIn } from './useBargeIn';
import { useTtsQueue } from './useTtsQueue';
import { useStreamingTurn } from './useStreamingTurn';
import { useTenant } from '../../contexts/TenantContext';
import { useQuery } from '@tanstack/react-query';
import { usageApi, campaignApi, aiApi } from '../../api/gateway';
import { SetupScreen, CARD_STYLE } from './components/SetupScreen';
import { TranscriptPanel } from './components/TranscriptPanel';
import { WarmthMeter } from './components/WarmthMeter';
import { HoldToRecordButton } from './components/HoldToRecordButton';

// Map platform language codes → BCP-47 tags for the Web Speech API (rec.lang).
// Bare 2-letter codes are unreliable for non-English recognition.
const SPEECH_LANG: Record<string, string> = {
  en: 'en-US',
  ru: 'ru-RU',
  uk: 'uk-UA',
};

type InputMode = 'auto' | 'walkie' | 'hold';
const INPUT_MODES: InputMode[] = ['auto', 'walkie', 'hold'];

// --- Main Train Page ---
export function TrainPage() {
  const { t } = useTranslation('train');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const locationState = location.state as { callType?: CallType; difficulty?: Difficulty } | null;
  const campaignId = searchParams.get('campaignId');
  const { isDemo, tenant } = useTenant();

  const { data: campaign } = useQuery({
    queryKey: ['campaign', campaignId],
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
      }
    : undefined;
  const {
    session,
    sessionRef,
    error: sessionError,
    configureSession,
    endCall,
    reset,
    appendUserTurn,
    appendProspectTurn,
    setProcessing,
    setActive,
    setSessionError,
  } = useCallSession();
  // Input mode: 'auto' = hands-free (barge-in + silence auto-stop, button disabled),
  // 'walkie' = tap to start / tap to stop, 'hold' = push-to-talk.
  const [inputMode, setInputMode] = useState<InputMode>('auto');

  // Fallback live transcription source (used when browser Web Speech is unavailable).
  const transcribeChunk = useCallback(
    (blob: Blob) => aiApi.transcribe(blob).then((r) => r.text),
    [],
  );

  const { isRecording, isProcessingAudio, audioBlob, transcriptionResult, interimTranscript, error: recorderError, startRecording, stopRecording } = useAudioRecorder({
    lang: SPEECH_LANG[session.language ?? 'en'] ?? 'en-US',
    silenceTimeoutMs: inputMode === 'auto' ? 1200 : null,
    transcribeChunk,
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  const ttsQueue = useTtsQueue(audioRef);

  const mutations = { appendUserTurn, appendProspectTurn, setProcessing, setActive, setSessionError };
  const { submitStreamingTurn, streamOpener, prefetchOpener, commitOpener, discardPrefetch, streamingContent, abortCurrentTurn } = useStreamingTurn(
    sessionRef,
    mutations,
    ttsQueue,
  );

  // Fingerprint the bits of config that determine the opener; used to match a speculative
  // prefetch against the config the user actually starts with.
  const configKey = useCallback(
    (c: CallConfig) =>
      JSON.stringify([c.callType, c.persona, c.language, c.difficulty, c.campaignId ?? null]),
    [],
  );

  // Speculative opener prefetch from the setup screen. Skipped in demo mode: demo tenants
  // have a tiny daily call quota, and a speculative call could exhaust it (or 429 the real
  // Start). Each prefetch is a real, tracked AI + TTS call for paid tenants.
  const handlePrefetch = useCallback(
    (config: CallConfig) => {
      if (isDemo) return;
      prefetchOpener(config, configKey(config));
    },
    [isDemo, prefetchOpener, configKey],
  );

  const handleBargeIn = useCallback(() => {
    // Ignore if user is already recording — re-triggering would reset the in-progress
    // transcription and discard partials.
    if (isRecording) return;
    abortCurrentTurn();
    void startRecording();
  }, [isRecording, abortCurrentTurn, startRecording]);

  const bargeIn = useBargeIn(handleBargeIn);

  const { data: usageSummary } = useQuery({
    queryKey: ['usage-summary'],
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
  });

  const callsUsedToday = (usageSummary?.today as { callsCompleted?: number } | null)?.callsCompleted ?? 0;
  const demoCallLimit = tenant?.demoLimits?.callsPerDay ?? 2;

  useEffect(() => {
    if (audioBlob && session.state === 'active') {
      void handleSubmitTurn(audioBlob, transcriptionResult);
    }
  }, [audioBlob]);

  // Abort any pending opener prefetch if the user leaves before starting.
  useEffect(() => () => discardPrefetch(), [discardPrefetch]);

  // Barge-in (auto-start) runs only in auto mode while the call is idle-active.
  // Switching to walkie/hold releases the monitor; switching back re-arms it.
  useEffect(() => {
    // Only arm barge-in when the prospect's TTS has finished — otherwise the mic
    // hears the speaker output and the AI transcribes itself.
    if (
      inputMode === 'auto' &&
      session.state === 'active' &&
      !isRecording &&
      !isProcessing &&
      !ttsQueue.isPlaying
    ) {
      void bargeIn.startMonitoring();
    } else {
      // Any other state (walkie/hold, recording, processing, TTS playing, ended) → disarm.
      bargeIn.stopMonitoring();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputMode, session.state, isRecording, isProcessing, ttsQueue.isPlaying]);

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
    // Barge-in re-arms via the mode-sync effect once the prospect's TTS finishes.
  };

  const handleEndCall = () => {
    // Tear down all live audio so the user can't be pulled back into the call.
    bargeIn.stopMonitoring();
    abortCurrentTurn();
    if (isRecording) stopRecording();
    ttsQueue.reset();
    endCall();
  };

  const handleGoToReport = () => {
    navigate('/report', {
      state: {
        session: {
          callType: session.callType,
          transcript: session.transcript,
          warmthFinal: session.warmthScore,
          startedAt: session.startedAt,
          campaignId: session.campaignId ?? campaignId ?? undefined,
        },
      },
    });
  };

  if (session.state === 'idle' || session.state === 'setup') {
    return (
      <>
        {isDemo && (
          <div className="max-w-2xl mx-auto px-4 pt-4">
            <div
              className={`text-sm px-3 py-2 rounded-lg ${
                callsUsedToday >= demoCallLimit ? 'text-red-300' : 'text-amber-300'
              }`}
              style={{
                background: callsUsedToday >= demoCallLimit
                  ? 'rgba(220, 38, 38, 0.15)'
                  : 'rgba(217, 119, 6, 0.15)',
                border: callsUsedToday >= demoCallLimit
                  ? '1px solid rgba(220, 38, 38, 0.3)'
                  : '1px solid rgba(217, 119, 6, 0.3)',
              }}
            >
              {t('demoUsage', { used: callsUsedToday, limit: demoCallLimit })}
            </div>
          </div>
        )}
        <SetupScreen
          initialPersona={campaignInitialPersona}
          initialCallType={locationState?.callType}
          initialDifficulty={locationState?.difficulty}
          campaignName={campaign?.name}
          campaignContext={campaignContext}
          campaignId={campaignId ?? undefined}
          onConfigPrefetch={handlePrefetch}
          onStart={async (config: CallConfig) => {
          setIsProcessing(true);
          try {
            configureSession(config);
            // If a matching prefetch is ready, commit it (releases buffered opener audio)
            // and seed the session from it. Otherwise generate the opener live.
            const cached = await commitOpener(configKey(config));
            if (cached) {
              appendProspectTurn(cached.text, cached.warmthDelta);
              setActive();
            } else {
              await streamOpener(config);
            }
            // Barge-in is armed by the mode-sync effect once the opener TTS finishes.
          } catch {
            // error shown via sessionError
          } finally {
            setIsProcessing(false);
          }
        }} />
      </>
    );
  }

  if (session.state === 'completed') {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
          style={{ background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.3)' }}
        >
          <svg className="w-8 h-8 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-brand-50 mb-2">{t('completed.title')}</h2>
        <p className="text-sm text-brand-300 mb-6">
          {t('completed.summary', { count: session.transcript.length, score: session.warmthScore.toFixed(1) })}
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={reset}
            className="px-4 py-2 text-sm font-medium text-brand-300 rounded-lg transition-all"
            style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
          >
            {t('completed.newCall')}
          </button>
          <button
            onClick={handleGoToReport}
            className="px-4 py-2 text-sm font-medium text-white rounded-lg transition-all"
            style={{
              background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
              boxShadow: '0 4px 16px rgba(0, 51, 230, 0.3)',
            }}
          >
            {t('completed.viewReport')}
          </button>
        </div>
      </div>
    );
  }

  // Active / processing call
  const isProcessingState = session.state === 'processing' || isProcessing || isProcessingAudio;
  const callTypeLabel = session.callType
    ? t(`callTypes.${session.callType}`, { defaultValue: session.callType.replace(/_/g, ' ') })
    : '';

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-brand-50">
            {session.persona?.name} — {session.persona?.title}, {session.persona?.company}
          </h2>
          <p className="text-xs text-brand-300">{callTypeLabel}</p>
        </div>
        <button
          onClick={handleEndCall}
          className="px-3 py-1.5 text-xs font-medium text-red-400 rounded-lg transition-colors hover:text-red-300"
          style={{ border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)' }}
        >
          {t('session.endCall')}
        </button>
      </div>

      {/* Warmth meter */}
      <div className="mb-4">
        <WarmthMeter score={session.warmthScore} />
      </div>

      {/* Error */}
      {(sessionError || recorderError) && (
        <div
          className="mb-4 rounded-lg px-3 py-2 text-sm text-red-300"
          style={{ background: 'rgba(220, 38, 38, 0.1)', border: '1px solid rgba(220, 38, 38, 0.25)' }}
        >
          {sessionError ?? recorderError}
        </div>
      )}

      {/* Transcript */}
      <div
        className="rounded-2xl flex flex-col min-h-[400px] max-h-[500px] mb-6 overflow-hidden"
        style={CARD_STYLE}
      >
        <div
          className="px-4 py-3"
          style={{ borderBottom: '1px solid rgb(var(--brand-rgb) / 0.12)', background: 'rgba(3, 11, 26, 0.4)' }}
        >
          <span className="text-xs font-medium text-brand-300">{t('session.transcript')}</span>
        </div>
        <TranscriptPanel
          transcript={session.transcript}
          streamingContent={streamingContent || undefined}
          interimTranscript={isRecording ? interimTranscript : undefined}
        />
      </div>

      {/* Controls */}
      <div className="flex flex-col items-center gap-3">
        {/* Input mode selector */}
        <div
          className="inline-flex rounded-lg p-1 gap-1"
          style={{ background: 'rgba(3, 11, 26, 0.5)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
        >
          {INPUT_MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setInputMode(m)}
              disabled={isRecording || isProcessingState}
              className="px-3 py-1.5 rounded-md text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background: inputMode === m ? 'rgba(0, 51, 230, 0.25)' : 'transparent',
                border: inputMode === m ? '1px solid rgba(0, 120, 255, 0.5)' : '1px solid transparent',
                color: inputMode === m ? '#f0f4ff' : '#85a8ff',
              }}
            >
              {t(`session.modes.${m}`)}
            </button>
          ))}
        </div>

        <HoldToRecordButton
          onPointerDown={() => {
            if (inputMode === 'auto') return;
            if (inputMode === 'walkie') {
              if (isRecording) {
                stopRecording();
              } else {
                // Release barge-in mic so SpeechRecognition captures cleanly.
                bargeIn.stopMonitoring();
                void startRecording();
              }
              return;
            }
            // hold (push-to-talk)
            bargeIn.stopMonitoring();
            void startRecording();
          }}
          onPointerUp={() => {
            // Release stops only in hold mode; walkie waits for next tap.
            if (inputMode === 'hold' && isRecording) stopRecording();
          }}
          isRecording={isRecording}
          isProcessing={isProcessingState}
          disabled={inputMode === 'auto' || isProcessingState}
        />
        <p className="text-xs text-brand-400">
          {isProcessingState
            ? session.transcript.length === 0
              ? t('session.prospectAnswering')
              : t('session.processing')
            : isRecording
            ? t('session.recording')
            : t(`session.modeHint.${inputMode}`)}
        </p>
      </div>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
