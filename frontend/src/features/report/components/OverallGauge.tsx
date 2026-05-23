const GRADE_STYLES: Record<string, { bg: string; border: string; color: string }> = {
  A: { bg: 'rgba(34,197,94,0.15)', border: 'rgba(34,197,94,0.4)', color: '#4ade80' },
  B: { bg: 'rgba(59,130,246,0.15)', border: 'rgba(59,130,246,0.4)', color: '#60a5fa' },
  C: { bg: 'rgba(234,179,8,0.15)', border: 'rgba(234,179,8,0.4)', color: '#facc15' },
  D: { bg: 'rgba(249,115,22,0.15)', border: 'rgba(249,115,22,0.4)', color: '#fb923c' },
  F: { bg: 'rgba(239,68,68,0.15)', border: 'rgba(239,68,68,0.4)', color: '#f87171' },
};

export function OverallGauge({ score, grade }: { score: number; grade: string }) {
  const g = GRADE_STYLES[grade] ?? { bg: 'rgb(var(--brand-rgb) / 0.15)', border: 'rgb(var(--brand-rgb) / 0.4)', color: '#85a8ff' };

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold"
        style={{ background: g.bg, border: `1px solid ${g.border}`, color: g.color }}
      >
        {grade}
      </div>
      <div className="text-3xl font-bold text-brand-50">{score.toFixed(0)}</div>
      <div className="text-xs text-brand-300">Overall score</div>
    </div>
  );
}
