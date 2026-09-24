import { useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';
import type { CallSession } from '../useCallSession';
import type { InterimTranscript } from '../useAudioRecorder';
import type { CoachHint } from '../useCoachHints';
import type { ConnectionState } from '../connectionState';
import { PhoneFrame } from './PhoneFrame';
import { TranscriptPanel } from './TranscriptPanel';
import { WarmthMeter } from './WarmthMeter';
import { CoachHintsPanel } from './CoachHintsPanel';

/**
 * The call, as a phone call (T2/T3/T4).
 *
 * What changed from the screen this replaces is the default, not the feature set. The transcript was
 * the centre and everything else was arranged around it; it is now behind **Show transcript**, and
 * the phone is what you look at (§2.4 item 4). Reading the prospect's line as it arrives is the
 * habit the simulator was accidentally training, and it is the opposite of the skill being
 * practised.
 *
 * **Everything that is a phone control is on the phone now**, which is the change that made the
 * handset worth drawing. End call and mute are on its screen; what is left out here is what a
 * handset genuinely does not have — the warmth meter, which is coaching, and the transcript, which
 * is the thing the phone exists to keep you from reading. The warmth meter took the space the mode
 * switcher gave up and is the second object on the page rather than a caption under the first.
 *
 * **`auto` is the only input mode (roadmap `D3·mode`).** Hold-to-talk is a walkie-talkie, not a
 * phone, and a switcher offering three ways to hold a phone call was the last piece of the old
 * chat-window metaphor. Two things follow that are worth knowing before treating this as finished.
 * The roadmap sequences this decision **after** `C6c` has a measured false-cut rate, because today
 * the turn still ends on the 1200 ms client silence detector and `hold` was the escape hatch for a
 * rep it keeps cutting off — shipping ahead of that ordering is deliberate, and `git log` for this
 * file is where the switcher comes back from if the complaints arrive. And mute is the control that
 * partly replaces it: the mic is armed the whole time the prospect is not speaking, so "stop
 * listening for a second" previously had no answer except hanging up.
 *
 * Failures appear **on the phone**, never as a banner in a corner (T4). The one exception below is
 * the per-turn error line, which is not a connection problem: "I did not hear that" is about the
 * last thing the rep said, and belongs next to the phone that will hear it again.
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
  muted: boolean;
  onToggleMute: () => void;
  errorMessage: string | null;
  onEndCall: () => void;
  audioRef: RefObject<HTMLAudioElement | null>;
  /** The prospect has the floor — drives the handset avatar. Fed by the TTS queue. */
  prospectSpeaking?: boolean;
  hints?: CoachHint[];
  hintsEnabled?: boolean;
  onToggleHints?: () => void;
  isResumed?: boolean;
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
  muted,
  onToggleMute,
  errorMessage,
  onEndCall,
  audioRef,
  prospectSpeaking = false,
  hints = [],
  hintsEnabled = true,
  onToggleHints,
  isResumed,
}: ActiveCallScreenProps) {
  const { t } = useTranslation('train');
  const [showTranscript, setShowTranscript] = useState(false);

  const awaitingFirstReply = transcript.length === 0 || hideOpenerText;
  // Mute outranks everything else this line could say. Every other value here describes a stage of a
  // turn that is not going to happen: with the mic off the recorder is never armed, so "just talk"
  // would be advice that cannot work, and the rep has no other way to find out why.
  const hint = muted
    ? t('session.mutedHint')
    : isProcessingState
      ? awaitingFirstReply
        ? t('session.prospectAnswering')
        : t('session.processing')
      : isRecording
        ? t('session.recording')
        : t('session.modeHint.auto');

  return (
    <div className="mx-auto w-[min(1100px,92%)] py-6">
      <div className="flex flex-col items-start gap-8 lg:flex-row lg:justify-center">
        {/* ── The phone and what stands beside it ────────────────────────────────────── */}
        <div className="flex w-full flex-col items-center gap-5 lg:w-auto">
          <PhoneFrame
            persona={persona}
            callTypeLabel={callTypeLabel}
            connection={connection}
            startedAt={startedAt}
            compact={showTranscript}
            speaking={prospectSpeaking}
            muted={muted}
            onToggleMute={onToggleMute}
            onEndCall={onEndCall}
          />

          {/* The two things a handset does not have, in the order they matter: how the call is
              going, and what to say next. Both are coaching, which is why they sit together beside
              the phone rather than inside the transcript — where the hints panel used to live, four
              gates deep, which is how it went a quarter without anyone seeing it. */}
          <div className="flex w-[17.5rem] max-w-full flex-col gap-4">
            <WarmthMeter score={warmthScore} />
            <CoachHintsPanel
              hints={hints}
              enabled={hintsEnabled}
              onToggle={onToggleHints ?? (() => {})}
            />
          </div>

          <p className="text-center text-caption text-content-muted">{hint}</p>

          {/* Per-turn trouble, not connection trouble — see the note at the top of this file. */}
          {errorMessage && (
            <p
              className={[
                'w-[17.5rem] max-w-full rounded-control px-3 py-2 text-center text-caption',
                errorMessage === 'session.noSpeech'
                  ? 'border border-brand-border bg-surface-card text-content-muted'
                  : 'border border-danger-border bg-danger-surface text-danger-on',
              ].join(' ')}
            >
              {errorMessage.startsWith('session.') ? t(errorMessage) : errorMessage}
            </p>
          )}

          {isResumed && (
            <p className="w-[17.5rem] max-w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2 text-center text-caption text-brand-on">
              {t('session.resumeBanner')}
            </p>
          )}

          <button
            type="button"
            onClick={() => setShowTranscript((open) => !open)}
            aria-expanded={showTranscript}
            className="rounded-control border border-brand-border px-3 py-1.5 text-label text-content-secondary transition-colors hover:bg-brand-surface hover:text-content-primary"
          >
            {showTranscript ? t('session.hideTranscript') : t('session.showTranscript')}
          </button>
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
                interimTranscript={isRecording ? interimTranscript : undefined}
              />
            </div>
          </div>
        )}
      </div>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
