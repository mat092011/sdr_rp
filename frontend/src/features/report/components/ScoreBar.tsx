export function ScoreBar({ label, score, feedback }: { label: string; score: number; feedback: string }) {
  const pct = Math.round(score * 10);
  const color = score >= 7 ? 'bg-green-500' : score >= 5 ? 'bg-yellow-400' : 'bg-red-400';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="font-semibold text-gray-900">{score.toFixed(1)}/10</span>
      </div>
      <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-gray-500 leading-relaxed">{feedback}</p>
    </div>
  );
}
