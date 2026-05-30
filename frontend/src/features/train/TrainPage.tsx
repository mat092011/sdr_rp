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
import { usageApi, campaignApi } from '../../api/gateway';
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
  const { isRecording, isProcessingAudio, audioBlob, transcriptionResult, interimTranscript, error: recorderError, startRecording, stopRecording } = useAudioRecorder({
    lang: SPEECH_LANG[session.language ?? 'en'] ?? 'en-US',
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoldModeRef = useRef(false);

  const ttsQueue = useTtsQueue(audioRef);

  const mutations = { appendUserTurn, appendProspectTurn, setProcessing, setActive, setSessionError };
  const { submitStreamingTurn, streamOpener, streamingContent, abortCurrentTurn } = useStreamingTurn(
    sessionRef,
    mutations,
    ttsQueue,
  );

  const handleBargeIn = useCallback(() => {
    abortCurrentTurn();
    void startRecording();
  }, [abortCurrentTurn, startRecording]);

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
    // Start barge-in monitoring once state returns to active (TTS queue may still be playing)
    void bargeIn.startMonitoring();
  };

  const handleEndCall = () => {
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
          onStart={async (config: CallConfig) => {
          setIsProcessing(true);
          try {
            configureSession(config);
            await streamOpener(config);
            void bargeIn.startMonitoring();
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
        <HoldToRecordButton
          onPointerDown={() => {
            if (isRecording) {
              // tap-to-stop (toggle mode)
              if (holdTimerRef.current) {
                clearTimeout(holdTimerRef.current);
                holdTimerRef.current = null;
              }
              stopRecording();
              return;
            }
            isHoldModeRef.current = false;
            void startRecording();
            holdTimerRef.current = setTimeout(() => {
              isHoldModeRef.current = true;
            }, 300);
          }}
          onPointerUp={() => {
            if (holdTimerRef.current) {
              clearTimeout(holdTimerRef.current);
              holdTimerRef.current = null;
            }
            if (isHoldModeRef.current) {
              // held long enough → stop on release
              stopRecording();
            }
            // else: tap mode, keep recording until next tap
          }}
          isRecording={isRecording}
          isProcessing={isProcessingState}
          disabled={isProcessingState}
        />
        <p className="text-xs text-brand-400">
          {isProcessingState
            ? session.transcript.length === 0
              ? t('session.prospectAnswering')
              : t('session.processing')
            : isRecording
            ? t('session.recording')
            : t('session.hint')}
        </p>
      </div>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
