export function WarmthDot({ score }: { score: number }) {
  const color = score >= 7 ? '#4ade80' : score >= 4 ? '#fbbf24' : '#f87171';
  return (
    <span className="text-xs font-semibold" style={{ color }}>
      {Number(score).toFixed(1)}/10
    </span>
  );
}
