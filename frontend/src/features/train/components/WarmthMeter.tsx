import { useTranslation } from 'react-i18next';

export function WarmthMeter({ score }: { score: number }) {
  const { t } = useTranslation('train');
  const pct = Math.round((score / 10) * 100);
  const barColor = score >= 7 ? '#22c55e' : score >= 4 ? '#eab308' : '#ef4444';
  const textColor = score >= 7 ? '#4ade80' : score >= 4 ? '#fbbf24' : '#f87171';
  const label = score >= 7 ? t('session.warmthWarm') : score >= 4 ? t('session.warmthNeutral') : t('session.warmthCold');

  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-medium text-brand-300 w-12 flex-shrink-0">{t('session.warmth')}</span>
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
