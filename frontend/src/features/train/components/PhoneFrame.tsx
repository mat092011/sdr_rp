import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConnectionState } from '../connectionState';
import type { CallSession } from '../useCallSession';

/**
 * The phone (T2/T4, §2.4 items 4–5) — the centre of the call screen and its status surface.
 *
 * The old screen was a transcript panel with controls under it: a chat window that happened to have
 * audio. The metaphor matters because the thing being practised is a *phone call*, and a rep who can
 * read the prospect's next line before hearing it is not practising listening. The transcript is
 * behind a button, and this is what is in front of it.
 *
 * **It is an actual handset now, not a card with a notch on it.** The frame is daisyUI's
 * `mockup-phone`, scoped to that one component by the plugin block at the top of `index.css`. The
 * device is `.nb-phone` there, shared with the landing's copy of this screen; `.tp-phone` adds the
 * width and the connection glow, and `.tp-screen` is everything you can read. What the borrowed
 * kilobyte buys is the pair of proportions the hand-drawn version was guessing at: `462 / 978`, and
 * a screen radius that is not the frame's.
 *
 * **The controls moved onto the screen, which is the point of drawing a phone at all.** End call is
 * not a button in the page's toolbar any more, and mute is a control this screen never had: in
 * hands-free mode the mic is armed the whole time the prospect is not speaking, so "stop listening
 * to me for a moment" had no answer except hanging up. Both live where a handset puts them, and the
 * mute key inverts to a filled cap when it is on — a muted mic and a prospect who has gone quiet
 * look identical until something on screen says which.
 *
 * **The glow is the state, not decoration.** A lit screen and a lit room around it mean the line is
 * open; both drop the moment it is not. That is the whole reason the brief asks for one, and why the
 * Impeccable `dark-glow` finding is waived in the stylesheet rather than applied — removing it would
 * leave the four connection states distinguished only by a line of small text, which is exactly the
 * failure T4 exists to prevent ("must read at a glance from across a desk").
 *
 * Colour is never the only carrier. The signal bars are a shape and nothing else, so they are
 * `aria-hidden`; the words beside them carry the state, and `role="status"` announces the change.
 */

/** How many bars are lit. `connecting` shows one and pulses; `lost` shows none. */
const SIGNAL_BY_STATE: Record<ConnectionState, number> = {
  connecting: 1,
  live: 4,
  degraded: 2,
  lost: 0,
};

const MicIcon = (
  <svg width="45%" height="45%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2a3 3 0 013 3v6a3 3 0 01-6 0V5a3 3 0 013-3z" />
    <path d="M19 11a7 7 0 01-14 0M12 18v4" />
  </svg>
);

/** The same mic with the line through it — the glyph every handset uses for "off". */
const MicOffIcon = (
  <svg width="45%" height="45%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 9v2a3 3 0 004.6 2.54M15 10.5V5a3 3 0 00-5.8-1.1" />
    <path d="M19 11a7 7 0 01-1.1 3.75M5 11a7 7 0 0011 6M12 18v4" />
    <path d="M3 3l18 18" />
  </svg>
);

/** Rotated, because a handset ends a call by putting the receiver back down. */
const EndCallIcon = (
  <svg width="45%" height="45%" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ transform: 'rotate(135deg)' }}>
    <path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.4 21 3 13.6 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
  </svg>
);

/** mm:ss from a start timestamp. Hours are not a case a practice call reaches. */
function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = String(Math.floor(total / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function CallTimer({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  if (startedAt === null) return null;
  return <span className="tp-screen-timer">{formatElapsed(now - startedAt)}</span>;
}

export function PhoneFrame({
  persona,
  callTypeLabel,
  connection,
  startedAt,
  compact = false,
  speaking = false,
  muted = false,
  onToggleMute,
  onEndCall,
}: {
  persona: CallSession['persona'];
  callTypeLabel: string;
  connection: ConnectionState;
  startedAt: number | null;
  /** Shrinks the phone when the transcript takes half the screen (T3). */
  compact?: boolean;
  /** The prospect is talking right now. */
  speaking?: boolean;
  /** The rep's mic is off. */
  muted?: boolean;
  /**
   * Both optional, and the controls appear only with them — the workbench passes
   * inert handlers so its four state swatches still show the whole screen.
   */
  onToggleMute?: () => void;
  onEndCall?: () => void;
}) {
  const { t } = useTranslation('train');
  const stateWord = t(`phone.state.${connection}`);

  return (
    <div className="tp-phone-shell" {...(compact ? { 'data-compact': '' } : {})}>
      <div
        role="group"
        // Named as a whole, so a screen reader reaching the phone hears what it is and what state it
        // is in before it reaches the individual lines inside it.
        aria-label={t('phone.ariaLabel', { name: persona?.name ?? '', state: stateWord })}
        data-state={connection}
        className="mockup-phone nb-phone tp-phone"
      >
        <div className="mockup-phone-camera" aria-hidden="true" />
        <div className="mockup-phone-display">
          <div className="tp-screen">
            {/* Where a handset puts its carrier and signal, carrying the one fact that is
                actually about the line. Announced, not just drawn — `role="status"` is polite,
                so it never interrupts the prospect's audio and lands in the gap instead. */}
            <p role="status" className="tp-screen-status">
              <span
                aria-hidden="true"
                className={`tp-signal${connection === 'connecting' ? ' animate-pulse' : ''}`}
                data-level={SIGNAL_BY_STATE[connection]}
              >
                <span />
                <span />
                <span />
                <span />
              </span>
              {stateWord}
            </p>

            <div className="tp-screen-who">
              <span className="tp-avatar" aria-hidden="true" {...(speaking ? { 'data-speaking': '' } : {})}>
                {(persona?.name ?? '?').charAt(0).toUpperCase()}
              </span>

              <div className="min-w-0 max-w-full">
                <p className="tp-screen-name">{persona?.name}</p>
                <p className="tp-screen-sub">{persona?.title}</p>
                <p className="tp-screen-sub" data-quiet="">
                  {persona?.company}
                </p>
              </div>

              {/* The timer keeps running while degraded — the call has not stopped, and freezing
                  it would say it had. What changes is the strip at the top. */}
              <CallTimer startedAt={startedAt} />

              {callTypeLabel && <span className="tp-screen-tag">{callTypeLabel}</span>}
            </div>

            {onToggleMute && onEndCall && (
              <div className="tp-screen-controls">
                <span className="tp-call-control">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-pressed={muted}
                    // Same string as the label under it, both ways round. A button whose
                    // accessible name says "Mute" under a visible word reading "Muted" is
                    // the 2.5.3 failure, and it is also just two names for one key.
                    aria-label={muted ? t('session.muted') : t('session.mute')}
                    className="tp-call-btn"
                  >
                    {muted ? MicOffIcon : MicIcon}
                  </button>
                  <span>{muted ? t('session.muted') : t('session.mute')}</span>
                </span>

                <span className="tp-call-control">
                  <button
                    type="button"
                    onClick={onEndCall}
                    aria-label={t('session.endCall')}
                    className="tp-call-btn"
                    data-tone="end"
                  >
                    {EndCallIcon}
                  </button>
                  {/* One word under the key, the whole phrase in its name. "Anruf beenden" and
                      "Завершити дзвінок" both wrap to two lines at this width, which left one key
                      captioned on one line and its neighbour on two — and a handset's keys are
                      labelled with one word each anyway. The short form is a prefix of the long one
                      in every locale, so the accessible name still contains the visible label. */}
                  <span>{t('session.endCallShort')}</span>
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
