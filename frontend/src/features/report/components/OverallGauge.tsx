import { useTranslation } from 'react-i18next';
import { GRADE_STYLES, GRADE_FALLBACK } from '../../../lib/styles';

/** Grade, score and label — the top-left of the coach report (T6). */
export function OverallGauge({ score, grade }: { score: number; grade: string }) {
  const { t } = useTranslation('report');
  const style = GRADE_STYLES[grade] ?? GRADE_FALLBACK;

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="flex size-16 items-center justify-center rounded-pill text-2xl font-bold motion-safe:animate-[gradeIn_var(--dur-slow)_var(--ease-out-expo)_both]"
        style={{ background: style.bg, border: `1px solid ${style.border}`, color: style.text }}
      >
        {grade}
      </div>
      <div className="text-3xl font-bold text-content-primary tabular-nums">
        {score.toFixed(0)}
        {/* Out of what was nowhere on screen; a 74 beside a grade B could as easily be a percentile. */}
        <span className="text-label font-medium text-content-muted">/100</span>
      </div>
      {/* Was a hard-coded English string on a screen that ships in four locales. */}
      <div className="text-caption text-content-muted">{t('overallScore')}</div>
    </div>
  );
}
