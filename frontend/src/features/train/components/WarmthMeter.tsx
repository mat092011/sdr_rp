import { useTranslation } from 'react-i18next';
import { warmthColor } from '../../../lib/styles';

/**
 * How the conversation is going, beside the phone (T2).
 *
 * Stacked rather than laid out on one line. The row form fitted "5.0 — Neutral" in a fixed 5rem
 * column and wrapped it onto two lines in Ukrainian ("5.0 — Нейтрально"), which is the ordinary
 * outcome of sizing a box to English and the reason the label sits above the bar here: the column
 * beside the phone is 264px wide in every locale, and only one of them is English.
 *
 * The number is stated as well as drawn, so the bar is never the only carrier.
 */
export function WarmthMeter({ score }: { score: number }) {
  const { t } = useTranslation('train');
  const pct = Math.round((score / 10) * 100);
  const { bar, text } = warmthColor(score);
  const label = score >= 7 ? t('session.warmthWarm') : score >= 4 ? t('session.warmthNeutral') : t('session.warmthCold');

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-caption font-medium text-content-muted">{t('session.warmth')}</span>
        <span className="truncate text-caption font-semibold tabular-nums" style={{ color: text }}>
          {score.toFixed(1)} · {label}
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-pill"
        role="meter"
        aria-valuenow={Number(score.toFixed(1))}
        aria-valuemin={0}
        aria-valuemax={10}
        aria-label={t('session.warmth')}
        style={{ background: 'rgb(var(--brand-rgb) / 0.15)' }}
      >
        <div
          className="h-full rounded-pill transition-[width] duration-500"
          style={{ width: `${pct}%`, background: bar }}
        />
      </div>
    </div>
  );
}
