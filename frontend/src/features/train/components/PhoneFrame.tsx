import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConnectionState } from '../connectionState';
import type { CallSession } from '../useCallSession';

/**
 * The phone (T2/T4, §2.4 items 4–5) — the centre of the call screen and its status surface.
 *
 * The old screen was a transcript panel with controls under it: a chat window that happened to have
 * audio. The metaphor matters because the thing being practised is a *phone call* — a rep who can
 * read the prospect's next line before hearing it is not practising listening, and the transcript is
 * the single biggest reason the simulator felt like a chat. It is behind a button now, and this is
 * what is in front of it.
 *
 * **The glow is the state, not decoration.** A lit screen means the line is open and the prospect is
 * listening; the glow drops the moment it is not. That is the whole reason the brief asks for one,
 * and it is why the Impeccable `dark-glow` finding is waived below rather than applied — removing it
 * would leave the four connection states distinguished only by a line of small text, which is
 * exactly the failure T4 exists to prevent ("must read at a glance from across a desk").
 *
 * Colour is not the only carrier. The dot is a colour and nothing else, so it is `aria-hidden` and
 * carries no information by itself — the words beside it do, the screen's own line does, and
 * `role="status"` announces both when they change.
 */

const RING_BY_STATE: Record<ConnectionState, string> = {
  // Deliberately no glow while connecting — the line is not open yet, and a lit screen would claim
  // the prospect can hear you before they can.
  connecting: 'shadow-none',
  live: 'shadow-[0_0_60px_-8px_rgb(var(--brand-rgb)/0.55)]',
  degraded: 'shadow-[0_0_40px_-10px_rgb(var(--warn-rgb)/0.45)]',
  lost: 'shadow-none',
};

const DOT_BY_STATE: Record<ConnectionState, string> = {
  connecting: 'bg-content-muted animate-pulse',
  live: 'bg-success',
  degraded: 'bg-warning',
  lost: 'bg-danger',
};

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
  return (
    <span className="font-mono text-heading tabular-nums text-content-primary">
      {formatElapsed(now - startedAt)}
    </span>
  );
}

export function PhoneFrame({
  persona,
  callTypeLabel,
  connection,
  startedAt,
  compact = false,
  speaking = false,
}: {
  persona: CallSession['persona'];
  callTypeLabel: string;
  connection: ConnectionState;
  startedAt: number | null;
  /** Shrinks the phone when the transcript takes half the screen (T3). */
  compact?: boolean;
  /** The prospect is talking right now. */
  speaking?: boolean;
}) {
  const { t } = useTranslation('train');

  return (
    <div
      role="group"
      // Named as a whole, so a screen reader reaching the phone hears what it is and what state it
      // is in before it reaches the individual lines inside it.
      aria-label={t('phone.ariaLabel', {
        name: persona?.name ?? '',
        state: t(`phone.state.${connection}`),
      })}
      className={[
        'relative shrink-0 rounded-[2.25rem] border-8 border-surface-page bg-surface-page',
        // impeccable-disable-next-line layout-transition: the phone has to make room for the transcript
        // A transform cannot replace the width here. The transcript slides in *beside* the phone
        // (T3), so scaling would shrink the picture while leaving a full-width hole where the phone
        // used to be, and the panel would open into empty space.
        'ring-1 ring-brand-border transition-[width,box-shadow] duration-500',
        // impeccable-disable-next-line dark-glow: the glow IS the connection state (§2.4 item 5)
        RING_BY_STATE[connection],
        compact ? 'w-[13rem]' : 'w-[16.5rem]',
      ].join(' ')}
    >
      {/* The notch. Purely there to make the object read as a phone rather than as a rounded card —
          which is the whole job of the frame, and the reason the object works at all. */}
      <span
        aria-hidden="true"
        className="absolute left-1/2 top-1 h-1.5 w-16 -translate-x-1/2 rounded-pill bg-brand-border"
      />

      <div
        className={[
          'flex flex-col items-center gap-4 rounded-[1.6rem] px-4 text-center transition-colors duration-500',
          compact ? 'py-8' : 'py-12',
          // The lit screen. `surface-card` is the app's raised surface, so a live call reads as the
          // brightest thing on the page in both themes without needing its own colour.
          connection === 'lost'
            ? 'bg-surface-pageAlt'
            : connection === 'connecting'
              ? 'bg-surface-card/70'
              : 'bg-surface-card',
        ].join(' ')}
      >
        <span
          className={[
            'flex items-center justify-center rounded-pill bg-brand-surface text-heading font-semibold text-brand-on',
            compact ? 'size-12' : 'size-16',
            // A ring that widens while the prospect speaks — the one piece of motion on the screen,
            // and it answers "whose turn is it" without a label.
            speaking ? 'ring-4 ring-brand/40' : 'ring-0 ring-transparent',
            'transition-[box-shadow] duration-200',
          ].join(' ')}
          aria-hidden="true"
        >
          {(persona?.name ?? '?').charAt(0).toUpperCase()}
        </span>

        <div className="min-w-0">
          <p className="truncate text-label font-semibold text-content-primary">{persona?.name}</p>
          <p className="truncate text-caption text-content-secondary">{persona?.title}</p>
          <p className="truncate text-caption text-content-muted">{persona?.company}</p>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          {/* The timer keeps running while degraded — the call has not stopped, and freezing it
              would say it had. What changes is the line underneath. */}
          {connection === 'connecting' || connection === 'lost' ? (
            <span className="text-label font-medium text-content-secondary">
              {t(`phone.state.${connection}`)}
            </span>
          ) : (
            <CallTimer startedAt={startedAt} />
          )}

          {/* Announced, not just drawn. `role="status"` is polite, so it never interrupts the
              prospect's audio — it lands in the gap. */}
          <p role="status" className="flex items-center gap-1.5 text-caption text-content-muted">
            <span aria-hidden="true" className={`size-1.5 rounded-pill ${DOT_BY_STATE[connection]}`} />
            {connection === 'degraded' ? t('phone.state.degraded') : callTypeLabel}
          </p>
        </div>
      </div>
    </div>
  );
}
