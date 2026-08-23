import { useTranslation } from 'react-i18next';
import type { CallSession } from '../useCallSession';
import { warmthColor } from '../../../lib/styles';

/**
 * The call is over (T5) — who it was with, how long it ran, and one thing to do next.
 *
 * The line that matters most here is the smallest one: **the call is not saved until the report
 * exists.** §2.4 item 1 made that literally true — a session with no coach report is deleted 24
 * hours later — and until now nothing on screen said so. A rep who closed this tab lost the call
 * and had no way to know that was going to happen.
 *
 * That is also why "View coaching report" is the primary action and "New call" is not styled like
 * one: the report is what turns a practice call into a thing that happened.
 */

/** m:ss, or "—" when the call never started properly. */
function duration(startedAt: number | null, endedAt: number): string {
  if (startedAt === null) return '—';
  const total = Math.max(0, Math.floor((endedAt - startedAt) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function CompletedScreen({
  persona,
  startedAt,
  endedAt,
  turnCount,
  warmthScore,
  onNewCall,
  onViewReport,
  canViewReport,
}: {
  persona: CallSession['persona'];
  startedAt: number | null;
  /** Frozen at the moment the call ended, so the figure does not keep climbing on this screen. */
  endedAt: number;
  turnCount: number;
  warmthScore: number;
  onNewCall: () => void;
  onViewReport: () => void;
  // A call the rep never spoke in has nothing to coach; hide the report CTA instead of
  // sending the user into a guaranteed "not enough conversation" screen.
  canViewReport: boolean;
}) {
  const { t } = useTranslation('train');
  const warmth = warmthColor(warmthScore);

  return (
    <div className="mx-auto w-[min(480px,92%)] py-16">
      <div className="space-y-5 rounded-panel border border-brand-border bg-surface-card/60 p-6 text-center backdrop-blur-card">
        <div>
          <h1 className="text-heading font-semibold text-content-primary">{t('completed.title')}</h1>
          {persona && (
            <p className="mt-0.5 text-label text-content-muted">
              {persona.name} · {persona.company}
            </p>
          )}
        </div>

        <dl className="grid grid-cols-3 gap-2">
          <div className="rounded-card border border-brand-border bg-surface-page/40 px-2 py-2.5">
            <dt className="text-caption text-content-muted">{t('completed.duration')}</dt>
            <dd className="mt-0.5 text-label font-semibold text-content-primary tabular-nums">
              {duration(startedAt, endedAt)}
            </dd>
          </div>
          <div className="rounded-card border border-brand-border bg-surface-page/40 px-2 py-2.5">
            <dt className="text-caption text-content-muted">{t('completed.turns')}</dt>
            <dd className="mt-0.5 text-label font-semibold text-content-primary tabular-nums">
              {turnCount}
            </dd>
          </div>
          <div className="rounded-card border border-brand-border bg-surface-page/40 px-2 py-2.5">
            <dt className="text-caption text-content-muted">{t('session.warmth')}</dt>
            <dd className="mt-0.5 text-label font-semibold tabular-nums" style={{ color: warmth.text }}>
              {warmthScore.toFixed(1)}
            </dd>
          </div>
        </dl>

        {canViewReport ? (
          <>
            <p className="rounded-card border border-warning-border bg-warning-surface px-3 py-2 text-caption text-warning-on">
              {t('completed.notSavedYet')}
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={onViewReport}
                className="w-full rounded-card py-2.5 text-label font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: 'var(--brand-gradient)' }}
              >
                {t('completed.viewReport')}
              </button>
              <button
                onClick={onNewCall}
                className="w-full rounded-card border border-brand-border py-2.5 text-label text-content-secondary transition-colors hover:bg-brand-surface hover:text-content-primary"
              >
                {t('completed.newCall')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-label text-content-muted">{t('completed.nothingToReport')}</p>
            <button
              onClick={onNewCall}
              className="w-full rounded-card py-2.5 text-label font-semibold text-white transition-opacity hover:opacity-90"
              style={{ background: 'var(--brand-gradient)' }}
            >
              {t('completed.newCall')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
