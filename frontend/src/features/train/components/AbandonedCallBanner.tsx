import { useTranslation } from 'react-i18next';

/**
 * Offered above the Train setup screen when the rep's last call ended without them deciding what to
 * do with it — the tab was closed, or the connection went.
 *
 * This replaces the resume banner. Resuming a conversation someone hung up on has no counterpart in
 * a real call, but the transcript is still worth something: it is the End Call screen the rep never
 * reached, so the two choices are the same ones they would have had there.
 *
 * Only rendered for a transcript with a coachable rep turn — the gateway filters that server-side,
 * because /ai/coach refuses anything else and a button that cannot work is worse than no button.
 */
export function AbandonedCallBanner({
  callTypeLabel,
  turnCount,
  isReporting,
  onReport,
  onDiscard,
}: {
  callTypeLabel: string;
  turnCount: number;
  isReporting: boolean;
  onReport: () => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation('train');

  return (
    <div
      className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3"
      style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.25)' }}
    >
      <div className="flex-1">
        <p className="text-sm font-semibold text-content-primary">{t('abandonedBanner.title')}</p>
        <p className="text-xs text-content-muted mt-0.5">
          {t('abandonedBanner.subtitle', { type: callTypeLabel, count: turnCount })}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onReport}
          disabled={isReporting}
          style={{ background: 'var(--brand-gradient)' }}
          className="px-4 py-2 text-sm font-semibold text-white rounded-lg hover:opacity-90 transition-opacity disabled:opacity-60"
        >
          {isReporting ? t('abandonedBanner.reporting') : t('abandonedBanner.report')}
        </button>
        <button
          onClick={onDiscard}
          disabled={isReporting}
          className="px-3 py-2 text-sm font-medium text-content-muted hover:text-content-primary transition-colors disabled:opacity-60"
        >
          {t('abandonedBanner.discard')}
        </button>
      </div>
    </div>
  );
}
