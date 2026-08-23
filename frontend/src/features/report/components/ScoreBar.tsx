export function ScoreBar({ label, score, feedback }: { label: string; score: number; feedback: string }) {
  const pct = Math.round(score * 10);
  const fill = score >= 7 ? 'rgb(var(--ok-text))' : score >= 5 ? '#facc15' : 'rgb(var(--bad-text))';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-content-secondary">{label}</span>
        <span className="font-semibold text-content-primary">{score.toFixed(1)}/10</span>
      </div>
      <div
        className="h-2.5 rounded-full overflow-hidden"
        style={{ background: 'rgb(var(--brand-rgb) / 0.12)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: fill }}
        />
      </div>
      <p className="text-xs text-content-muted leading-relaxed">{feedback}</p>
    </div>
  );
}
