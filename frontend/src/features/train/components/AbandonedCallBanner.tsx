import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/ui';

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
    <div role="status" className="flex flex-col gap-3 rounded-card border border-brand-border bg-brand-surface p-4 sm:flex-row sm:items-center">
      <div className="flex-1">
        <p className="text-label font-semibold text-content-primary">{t('abandonedBanner.title')}</p>
        <p className="mt-0.5 text-caption text-content-muted">
          {t('abandonedBanner.subtitle', { type: callTypeLabel, count: turnCount })}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={onReport} disabled={isReporting} aria-busy={isReporting}>
          {isReporting ? t('abandonedBanner.reporting') : t('abandonedBanner.report')}
        </Button>
        <Button variant="quiet" size="sm" onClick={onDiscard} disabled={isReporting}>
          {t('abandonedBanner.discard')}
        </Button>
      </div>
    </div>
  );
}
