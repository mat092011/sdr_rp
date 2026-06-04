import { GRADE_STYLES, GRADE_FALLBACK } from '../../../lib/styles';

export function OverallGauge({ score, grade }: { score: number; grade: string }) {
  const g = GRADE_STYLES[grade] ?? GRADE_FALLBACK;

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold"
        style={{ background: g.bg, border: `1px solid ${g.border}`, color: g.text }}
      >
        {grade}
      </div>
      <div className="text-3xl font-bold text-content-primary">{score.toFixed(0)}</div>
      <div className="text-xs text-content-muted">Overall score</div>
    </div>
  );
}
