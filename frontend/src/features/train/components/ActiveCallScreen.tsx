import { useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';
import type { CallSession } from '../useCallSession';
import type { InterimTranscript } from '../useAudioRecorder';
import type { CoachHint } from '../realtime/useRealtimeCall';
import type { ConnectionState } from '../connectionState';
import { ToggleGroup, ToggleGroupItem } from '../../../components/ui/base';
import { PhoneFrame } from './PhoneFrame';
import { TranscriptPanel } from './TranscriptPanel';
import { WarmthMeter } from './WarmthMeter';
import { HoldToRecordButton } from './HoldToRecordButton';
import { CoachHintsPanel } from './CoachHintsPanel';

export type InputMode = 'auto' | 'walkie' | 'hold';
const INPUT_MODES: InputMode[] = ['auto', 'walkie', 'hold'];

/**
 * The call, as a phone call (T2/T3/T4).
 *
 * What changed from the screen this replaces is the default, not the feature set. The transcript was
 * the centre and everything else was arranged around it; it is now behind **Show transcript**, and
 * the phone is what you look at (§2.4 item 4). Reading the prospect's line as it arrives is the
 * habit the simulator was accidentally training, and it is the opposite of the skill being
 * practised.
 *
 * Nothing was removed. Input mode, hold-to-talk, the warmth meter, the coach-hints panel and the
 * live captions are all still here — the transcript is one click away and stays open for the rest of
 * the call once it is.
 *
 * Failures appear **on the phone**, never as a banner in a corner (T4). The one exception below is
 * the per-turn error line, which is not a connection problem: "I did not hear that" is about the
 * last thing the rep said, and belongs next to the control that will retry it.
 */

interface ActiveCallScreenProps {
  persona: CallSession['persona'];
  callTypeLabel: string;
  warmthScore: number;
  startedAt: number | null;
  connection: ConnectionState;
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
  startedAt,
  connection,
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
  const [showTranscript, setShowTranscript] = useState(false);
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

  return (
    <div className="mx-auto w-[min(1100px,92%)] py-6">
      <div className="flex flex-col items-start gap-8 lg:flex-row lg:justify-center">
        {/* ── The phone and its controls ─────────────────────────────────────────────── */}
        <div className="flex w-full flex-col items-center gap-5 lg:w-auto">
          <PhoneFrame
            persona={persona}
            callTypeLabel={callTypeLabel}
            connection={connection}
            startedAt={startedAt}
            compact={showTranscript}
            speaking={speaking.prospect}
          />

          <div className="w-[16.5rem] max-w-full">
            <WarmthMeter score={warmthScore} />
          </div>

          {!isRealtime && !handsFreeOnly && (
            <>
              <ToggleGroup
                value={[inputMode]}
                onValueChange={(next) => {
                  const picked = next[0];
                  if (INPUT_MODES.includes(picked as InputMode)) setInputMode(picked as InputMode);
                }}
                aria-label={t('session.inputModeLabel')}
              >
                {INPUT_MODES.map((mode) => (
                  <ToggleGroupItem
                    key={mode}
                    value={mode}
                    disabled={isRecording || isProcessingState}
                    className="px-2.5 py-1 text-caption"
                  >
                    {t(`session.modes.${mode}`)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <HoldToRecordButton
                onPointerDown={onPointerDown}
                onPointerUp={onPointerUp}
                isRecording={isRecording}
                isProcessing={isProcessingState}
                disabled={inputMode === 'auto' || isProcessingState}
              />
            </>
          )}

          <div className="flex flex-col items-center gap-1.5">
            <p className="text-center text-caption text-content-muted">{hint}</p>
            {/* Which lane is carrying the call. Kept from the screen this replaces, and kept *off*
                the phone: the phone answers "is the line open", and mixing "which pipeline" into
                that is how a rep on a working Standard call reads their own screen as a fault. */}
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-brand-border px-2 py-0.5 text-caption text-content-muted">
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-pill ${isRealtime ? 'bg-success' : 'bg-content-muted'}`}
              />
              {t(isRealtime ? 'session.modeBadge.realtime' : 'session.modeBadge.standard')}
            </span>
          </div>

          {/* Per-turn trouble, not connection trouble — see the note at the top of this file. */}
          {errorMessage && (
            <p
              className={[
                'w-[16.5rem] max-w-full rounded-control px-3 py-2 text-center text-caption',
                errorMessage === 'session.noSpeech'
                  ? 'border border-brand-border bg-surface-card text-content-muted'
                  : 'border border-danger-border bg-danger-surface text-danger-on',
              ].join(' ')}
            >
              {errorMessage.startsWith('session.') ? t(errorMessage) : errorMessage}
            </p>
          )}

          {isResumed && (
            <p className="w-[16.5rem] max-w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2 text-center text-caption text-brand-on">
              {t('session.resumeBanner')}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTranscript((open) => !open)}
              aria-expanded={showTranscript}
              className="rounded-control border border-brand-border px-3 py-1.5 text-label text-content-secondary transition-colors hover:bg-brand-surface hover:text-content-primary"
            >
              {showTranscript ? t('session.hideTranscript') : t('session.showTranscript')}
            </button>
            <button
              type="button"
              onClick={onEndCall}
              className="rounded-control bg-danger-solid px-3 py-1.5 text-label font-medium text-danger-on-solid transition-opacity hover:opacity-90"
            >
              {t('session.endCall')}
            </button>
          </div>
        </div>

        {/* ── The transcript, once asked for (T3) ────────────────────────────────────── */}
        {showTranscript && (
          <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
            <div className="flex max-h-[32rem] min-h-[24rem] flex-col overflow-hidden rounded-panel border border-brand-border bg-surface-card/60">
              <div className="border-b border-brand-border bg-surface-page/40 px-4 py-2.5">
                <span className="text-caption font-medium text-content-muted">
                  {t('session.transcript')}
                </span>
              </div>
              <TranscriptPanel
                transcript={hideOpenerText ? [] : transcript}
                streamingContent={hideOpenerText ? undefined : streamingContent || undefined}
                interimTranscript={!isRealtime && isRecording ? interimTranscript : undefined}
                variant={isRealtime ? 'captions' : 'bubbles'}
                prospectName={persona?.name}
              />
            </div>

            {/* Realtime-only, and only alongside the transcript: a hint is a line to read, so it
                belongs with the other lines to read rather than beside a phone you are meant to be
                listening to. */}
            {isRealtime && (
              <CoachHintsPanel
                hints={hints}
                enabled={hintsEnabled}
                onToggle={onToggleHints ?? (() => {})}
              />
            )}
          </div>
        )}
      </div>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
