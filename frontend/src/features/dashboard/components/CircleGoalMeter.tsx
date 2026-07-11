// ─── Circle Goal Meter ───────────────────────────────────────────────────────

export const RADIUS = 38;
export const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function CircleGoalMeter({
  label,
  current,
  target,
}: {
  label: string;
  current: number;
  target: number;
}) {
  const pct = target > 0 ? Math.min(current / target, 1) : 0;
  const offset = CIRCUMFERENCE * (1 - pct);
  const color = pct >= 1 ? 'rgb(var(--ok-text))' : pct >= 0.6 ? 'rgb(var(--warn-text))' : 'var(--brand)';

  return (
    <div className="flex flex-col items-center gap-2 min-w-0 flex-1">
      <div className="relative w-full max-w-[100px] min-w-[60px] aspect-square">
        <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
          {/* Background ring */}
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="rgb(var(--brand-rgb) / 0.15)"
            strokeWidth="7"
          />
          {/* Progress arc */}
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
            transform="rotate(-90 50 50)"
            style={{ transition: 'stroke-dashoffset 0.5s ease, stroke 0.3s ease' }}
          />
        </svg>
        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-bold" style={{ color: 'rgb(var(--text-primary))', lineHeight: 1 }}>
            {current}
          </span>
          <span className="text-xs" style={{ color: 'var(--brand)', lineHeight: 1 }}>
            / {target}
          </span>
        </div>
      </div>
      <span className="text-xs font-medium" style={{ color: 'rgb(var(--text-muted))' }}>
        {label}
      </span>
    </div>
  );
}
