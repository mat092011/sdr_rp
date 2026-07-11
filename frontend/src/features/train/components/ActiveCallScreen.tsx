import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';
import type { CallSession } from '../useCallSession';
import { cardClass } from '../../../lib/styles';
import { TranscriptPanel } from './TranscriptPanel';
import { WarmthMeter } from './WarmthMeter';
import { HoldToRecordButton } from './HoldToRecordButton';

export type InputMode = 'auto' | 'walkie' | 'hold';
const INPUT_MODES: InputMode[] = ['auto', 'walkie', 'hold'];

interface ActiveCallScreenProps {
  persona: CallSession['persona'];
  callTypeLabel: string;
  warmthScore: number;
  transcript: TranscriptTurn[];
  streamingContent: string;
  interimTranscript: string;
  isRecording: boolean;
  // Opener text streams in before its audio — keep it hidden (loader only) until voice starts.
  hideOpenerText: boolean;
  isProcessingState: boolean;
  inputMode: InputMode;
  setInputMode: (mode: InputMode) => void;
  onPointerDown: () => void;
  onPointerUp: () => void;
  errorMessage: string | null;
  onEndCall: () => void;
  audioRef: RefObject<HTMLAudioElement | null>;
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
  isResumed,
  handsFreeOnly = false,
}: ActiveCallScreenProps) {
  const { t } = useTranslation('train');

  // Before any prospect turn (or during the opener gap), show "prospect answering" rather than
  // the generic "processing" hint.
  const awaitingFirstReply = transcript.length === 0 || hideOpenerText;
  const hint = isProcessingState
    ? awaitingFirstReply
      ? t('session.prospectAnswering')
      : t('session.processing')
    : isRecording
    ? t('session.recording')
    : handsFreeOnly
    ? t('session.modeHint.auto')
    : t(`session.modeHint.${inputMode}`);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-content-primary">
            {persona?.name} — {persona?.title}, {persona?.company}
          </h2>
          <p className="text-xs text-content-muted">{callTypeLabel}</p>
        </div>
        <button
          onClick={onEndCall}
          className="px-3 py-1.5 text-xs font-medium text-red-400 rounded-lg transition-colors hover:text-red-300"
          style={{ border: '1px solid rgb(var(--bad-rgb) / 0.3)', background: 'rgb(var(--bad-rgb) / 0.08)' }}
        >
          {t('session.endCall')}
        </button>
      </div>

      {/* Resume hint */}
      {isResumed && (
        <div
          className="mb-4 rounded-lg px-3 py-2 text-sm text-content-muted"
          style={{ background: 'rgb(var(--brand-600-rgb) / 0.1)', border: '1px solid rgb(var(--accent-rgb) / 0.25)' }}
        >
          {t('session.resumeBanner')}
        </div>
      )}

      {/* Warmth meter */}
      <div className="mb-4">
        <WarmthMeter score={warmthScore} />
      </div>

      {/* Error / soft hint. The no-speech case is a gentle prompt, not a failure. */}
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
            {errorMessage}
          </div>
        )
      )}

      {/* Transcript */}
      <div className={`${cardClass} rounded-2xl flex flex-col min-h-[400px] max-h-[500px] mb-6 overflow-hidden`}>
        <div
          className="px-4 py-3"
          style={{ borderBottom: '1px solid rgb(var(--brand-rgb) / 0.12)', background: 'rgb(var(--surface-page) / 0.4)' }}
        >
          <span className="text-xs font-medium text-content-muted">{t('session.transcript')}</span>
        </div>
        <TranscriptPanel
          transcript={hideOpenerText ? [] : transcript}
          streamingContent={hideOpenerText ? undefined : streamingContent || undefined}
          interimTranscript={isRecording ? interimTranscript : undefined}
        />
      </div>

      {/* Controls */}
      <div className="flex flex-col items-center gap-3">
        {!handsFreeOnly && <>
          <div
            className="inline-flex rounded-lg p-1 gap-1"
            style={{ background: 'rgb(var(--surface-page) / 0.5)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
          >
            {INPUT_MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setInputMode(m)}
                disabled={isRecording || isProcessingState}
                className="px-3 py-1.5 rounded-md text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  background: inputMode === m ? 'rgb(var(--brand-600-rgb) / 0.25)' : 'transparent',
                  border: inputMode === m ? '1px solid rgb(var(--accent-rgb) / 0.5)' : '1px solid transparent',
                  color: inputMode === m ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
                }}
              >
                {t(`session.modes.${m}`)}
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
