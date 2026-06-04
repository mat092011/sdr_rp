import { useTranslation } from 'react-i18next';

/**
 * Resume banner shown above the Train setup screen when an unfinished call draft exists.
 * "Resume" feeds the draft into the existing resumeSession() path; "Discard" finalizes it.
 */
export function ResumeCallBanner({
  callTypeLabel,
  turnCount,
  onResume,
  onDiscard,
}: {
  callTypeLabel: string;
  turnCount: number;
  onResume: () => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation('train');

  return (
    <div
      className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3"
      style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.25)' }}
    >
      <div className="flex-1">
        <p className="text-sm font-semibold text-content-primary">{t('resumeBanner.title')}</p>
        <p className="text-xs text-content-muted mt-0.5">
          {t('resumeBanner.subtitle', { type: callTypeLabel, count: turnCount })}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onResume}
          style={{ background: 'var(--brand-gradient)' }}
          className="px-4 py-2 text-sm font-semibold text-white rounded-lg hover:opacity-90 transition-opacity"
        >
          {t('resumeBanner.resume')}
        </button>
        <button
          onClick={onDiscard}
          className="px-3 py-2 text-sm font-medium text-content-muted hover:text-content-primary transition-colors"
        >
          {t('resumeBanner.discard')}
        </button>
      </div>
    </div>
  );
}
