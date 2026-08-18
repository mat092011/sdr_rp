import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';
import type { CallSession } from '../useCallSession';
import type { InterimTranscript } from '../useAudioRecorder';
import type { CoachHint } from '../realtime/useRealtimeCall';
import { cardClass } from '../../../lib/styles';
import { TranscriptPanel } from './TranscriptPanel';
import { WarmthMeter } from './WarmthMeter';
import { HoldToRecordButton } from './HoldToRecordButton';
import { CoachHintsPanel } from './CoachHintsPanel';
import { SpeakingIndicator } from './SpeakingIndicator';

export type InputMode = 'auto' | 'walkie' | 'hold';
const INPUT_MODES: InputMode[] = ['auto', 'walkie', 'hold'];

interface ActiveCallScreenProps {
  persona: CallSession['persona'];
  callTypeLabel: string;
  warmthScore: number;
  transcript: TranscriptTurn[];
  streamingContent: string;
  interimTranscript: InterimTranscript;
  isRecording: boolean;
  hideOpenerText: boolean;
  isProcessingState: boolean;
  inputMode: InputMode;
  setInputMode: (mode: InputMode) => void;
  onPointerDown: () => void;
  onPointerUp: () => void;
  errorMessage: string | null;
  onEndCall: () => void;
  audioRef: RefObject<HTMLAudioElement | null>;
  connectionMode: 'realtime' | 'http';
  speaking?: { user: boolean; prospect: boolean };
  hints?: CoachHint[];
  hintsEnabled?: boolean;
  onToggleHints?: () => void;
  isResumed?: boolean;
  handsFreeOnly?: boolean;
}

export function ActiveCallScreen({
  persona,
  callTypeLabel,
  warmthScore,
  transcript,
  streamingContent,
  interimTranscript,
  isRecording,
  hideOpenerText,
  isProcessingState,
  inputMode,
  setInputMode,
  onPointerDown,
  onPointerUp,
  errorMessage,
  onEndCall,
  audioRef,
  connectionMode,
  speaking = { user: false, prospect: false },
  hints = [],
  hintsEnabled = false,
  onToggleHints,
  isResumed,
  handsFreeOnly = false,
}: ActiveCallScreenProps) {
  const { t } = useTranslation('train');
  const isRealtime = connectionMode === 'realtime';
  const awaitingFirstReply = transcript.length === 0 || hideOpenerText;
  const hint = isRealtime
    ? t('session.liveHint')
    : isProcessingState
    ? awaitingFirstReply
      ? t('session.prospectAnswering')
      : t('session.processing')
    : isRecording
    ? t('session.recording')
    : handsFreeOnly
    ? t('session.modeHint.auto')
    : t(`session.modeHint.${inputMode}`);

  const transcriptCard = (
    <div className={`${cardClass} rounded-2xl flex flex-col min-h-[400px] max-h-[500px] overflow-hidden`}>
      <div
        className="px-4 py-3"
        style={{ borderBottom: '1px solid rgb(var(--brand-rgb) / 0.12)', background: 'rgb(var(--surface-page) / 0.4)' }}
      >
        <span className="text-xs font-medium text-content-muted">{t('session.transcript')}</span>
      </div>
      <TranscriptPanel
        transcript={hideOpenerText ? [] : transcript}
        streamingContent={hideOpenerText ? undefined : streamingContent || undefined}
        interimTranscript={!isRealtime && isRecording ? interimTranscript : undefined}
        variant={isRealtime ? 'captions' : 'bubbles'}
        prospectName={persona?.name}
      />
    </div>
  );

  return (
    <div className={`${isRealtime ? 'max-w-6xl' : 'max-w-3xl'} mx-auto px-4 py-6`}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-content-primary">
            {persona?.name} — {persona?.title}, {persona?.company}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className="text-xs text-content-muted">{callTypeLabel}</p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/15 px-2 py-0.5 text-[10px] font-medium text-content-muted">
              <span className={`h-1.5 w-1.5 rounded-full ${isRealtime ? 'bg-green-400' : 'bg-content-faint'}`} />
              {t(isRealtime ? 'session.modeBadge.realtime' : 'session.modeBadge.standard')}
            </span>
          </div>
        </div>
        <button
          onClick={onEndCall}
          className="px-3 py-1.5 text-xs font-medium text-red-400 rounded-lg transition-colors hover:text-red-300"
          style={{ border: '1px solid rgb(var(--bad-rgb) / 0.3)', background: 'rgb(var(--bad-rgb) / 0.08)' }}
        >
          {t('session.endCall')}
        </button>
      </div>

      {isResumed && (
        <div
          className="mb-4 rounded-lg px-3 py-2 text-sm text-content-muted"
          style={{ background: 'rgb(var(--brand-600-rgb) / 0.1)', border: '1px solid rgb(var(--accent-rgb) / 0.25)' }}
        >
          {t('session.resumeBanner')}
        </div>
      )}

      <div className="mb-4"><WarmthMeter score={warmthScore} /></div>

      {/* A `session.*` value is an i18n key from useStreamingTurn, so it is translated here (E14) —
          `noSpeech` is a soft hint and keeps the muted style, the rest are real failures. Anything
          else is a recorder code or a fallback notice and still renders as it arrives. */}
      {errorMessage && (
        errorMessage === 'session.noSpeech' ? (
          <div
            className="mb-4 rounded-lg px-3 py-2 text-sm text-content-muted"
            style={{ background: 'rgb(var(--surface-page) / 0.5)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
          >
            {t('session.noSpeech')}
          </div>
        ) : (
          <div
            className="mb-4 rounded-lg px-3 py-2 text-sm text-red-300"
            style={{ background: 'rgb(var(--error-rgb) / 0.1)', border: '1px solid rgb(var(--error-rgb) / 0.25)' }}
          >
            {errorMessage.startsWith('session.') ? t(errorMessage) : errorMessage}
          </div>
        )
      )}

      {isRealtime ? (
        <>
          <div className="mb-4"><SpeakingIndicator speaking={speaking} personaName={persona?.name ?? ''} /></div>
          <div className="mb-6 grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">{transcriptCard}</div>
            <CoachHintsPanel
              hints={hints}
              enabled={hintsEnabled}
              onToggle={onToggleHints ?? (() => {})}
            />
          </div>
        </>
      ) : (
        <div className="mb-6">{transcriptCard}</div>
      )}

      <div className="flex flex-col items-center gap-3">
        {!isRealtime && !handsFreeOnly && <>
          <div
            className="inline-flex rounded-lg p-1 gap-1"
            style={{ background: 'rgb(var(--surface-page) / 0.5)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
          >
            {INPUT_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setInputMode(mode)}
                disabled={isRecording || isProcessingState}
                className="px-3 py-1.5 rounded-md text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  background: inputMode === mode ? 'rgb(var(--brand-600-rgb) / 0.25)' : 'transparent',
                  border: inputMode === mode ? '1px solid rgb(var(--accent-rgb) / 0.5)' : '1px solid transparent',
                  color: inputMode === mode ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
                }}
              >
                {t(`session.modes.${mode}`)}
              </button>
            ))}
          </div>
          <HoldToRecordButton
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            isRecording={isRecording}
            isProcessing={isProcessingState}
            disabled={inputMode === 'auto' || isProcessingState}
          />
        </>}
        <p className="text-xs text-brand">{hint}</p>
      </div>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
