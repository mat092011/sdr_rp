export function TalkRatioBar({ ratio }: { ratio: number }) {
  const repPct = Math.round(ratio);
  const prospectPct = 100 - repPct;
  const isGood = repPct <= 50;
  const fill = isGood ? '#00b4ff' : '#fb923c';

  return (
    <div>
      <div className="flex items-center justify-between text-xs font-medium text-content-muted mb-1">
        <span>You ({repPct}%)</span>
        <span>Prospect ({prospectPct}%)</span>
      </div>
      <div
        className="h-3 rounded-full overflow-hidden flex"
        style={{ background: 'rgb(var(--brand-rgb) / 0.12)' }}
      >
        <div
          className="h-full transition-all duration-700"
          style={{ width: `${repPct}%`, background: fill }}
        />
      </div>
      <p className="text-xs text-content-muted mt-1">
        {isGood ? 'Good talk ratio — you are listening well.' : 'You are talking too much. Aim for under 50%.'}
      </p>
    </div>
  );
}
