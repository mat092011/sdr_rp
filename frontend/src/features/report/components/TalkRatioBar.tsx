import { useTranslation } from 'react-i18next';

/**
 * How much of the call the rep did the talking (T6).
 *
 * `ratio` arrives as a percentage, not a fraction — the name says otherwise and the model supplies
 * it, so it is read as given rather than rescaled here.
 *
 * All four strings were hard-coded English, on a screen that ships in four locales, and both bar
 * colours were hex literals that ignored the theme.
 */
export function TalkRatioBar({ ratio }: { ratio: number }) {
  const { t } = useTranslation('report');
  const repPct = Math.max(0, Math.min(100, Math.round(ratio)));
  const prospectPct = 100 - repPct;
  const isGood = repPct <= 50;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-caption font-medium text-content-muted">
        <span>{t('talkRatio.you', { pct: repPct })}</span>
        <span>{t('talkRatio.prospect', { pct: prospectPct })}</span>
      </div>
      <div
        className="flex h-3 overflow-hidden rounded-pill"
        role="meter"
        aria-valuenow={repPct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t('talkRatio.label')}
        style={{ background: 'rgb(var(--brand-rgb) / 0.12)' }}
      >
        <div
          className={`h-full transition-[width] duration-(--dur-entrance) ease-out-expo ${isGood ? 'bg-accent' : 'bg-grade-d'}`}
          style={{ width: `${repPct}%` }}
        />
      </div>
      <p className="mt-1 text-caption text-content-muted">
        {isGood ? t('talkRatio.good') : t('talkRatio.tooMuch')}
      </p>
    </div>
  );
}
