export function PillarBar({ label, score }: { label: string; score: number }) {
  const pct = Math.round(score * 10);
  const color = score >= 7 ? '#4ade80' : score >= 5 ? '#fbbf24' : '#f87171';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-[#85a8ff]">{label}</span>
        <span className="text-[#f0f4ff] font-medium">{score.toFixed(1)}</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(77,120,255,0.15)' }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}
