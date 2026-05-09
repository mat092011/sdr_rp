export function TalkRatioBar({ ratio }: { ratio: number }) {
  const repPct = Math.round(ratio * 100);
  const prospectPct = 100 - repPct;
  const isGood = repPct <= 50;

  return (
    <div>
      <div className="flex items-center justify-between text-xs font-medium text-gray-500 mb-1">
        <span>You ({repPct}%)</span>
        <span>Prospect ({prospectPct}%)</span>
      </div>
      <div className="h-3 rounded-full overflow-hidden flex">
        <div
          className={`h-full transition-all duration-700 ${isGood ? 'bg-blue-500' : 'bg-orange-400'}`}
          style={{ width: `${repPct}%` }}
        />
        <div className="h-full bg-gray-200 flex-1" />
      </div>
      <p className="text-xs text-gray-500 mt-1">
        {isGood ? 'Good talk ratio — you are listening well.' : 'You are talking too much. Aim for under 50%.'}
      </p>
    </div>
  );
}
