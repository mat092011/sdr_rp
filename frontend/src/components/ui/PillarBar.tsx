import { scoreColor } from '../../lib/styles';

/** Labelled 0–10 score bar. Canonical version — replaces the two duplicates. */
export function PillarBar({ label, score }: { label: string; score: number }) {
  const pct = Math.round(score * 10);
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-content-muted">{label}</span>
        <span className="font-medium text-content-primary">{score.toFixed(1)}</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgb(var(--brand-rgb) / 0.15)' }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: scoreColor(score) }} />
      </div>
    </div>
  );
}
