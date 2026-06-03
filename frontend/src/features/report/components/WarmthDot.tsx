export function WarmthDot({ score }: { score: number }) {
  const color = score >= 7 ? 'rgb(var(--ok-text))' : score >= 4 ? 'rgb(var(--warn-text))' : 'rgb(var(--bad-text))';
  return (
    <span className="text-xs font-semibold" style={{ color }}>
      {Number(score).toFixed(1)}/10
    </span>
  );
}
