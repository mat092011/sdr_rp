import { useTranslation } from 'react-i18next';
import { warmthColor } from '../../../lib/styles';

export function WarmthMeter({ score }: { score: number }) {
  const { t } = useTranslation('train');
  const pct = Math.round((score / 10) * 100);
  const { bar: barColor, text: textColor } = warmthColor(score);
  const label = score >= 7 ? t('session.warmthWarm') : score >= 4 ? t('session.warmthNeutral') : t('session.warmthCold');

  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-medium text-content-muted w-12 flex-shrink-0">{t('session.warmth')}</span>
      <div
        className="flex-1 h-2 rounded-full overflow-hidden"
        style={{ background: 'rgb(var(--brand-rgb) / 0.15)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>
      <span className="text-xs font-semibold w-20 text-right" style={{ color: textColor }}>
        {score.toFixed(1)} — {label}
      </span>
    </div>
  );
}
