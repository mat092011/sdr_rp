import type { ReactNode } from 'react';

/**
 * Demo-mode usage limit pill ("X of Y used today"). Red when the limit is
 * reached, amber otherwise. Replaces the copy-pasted block in the
 * generate / research / sequences / train feature pages.
 */
export function DemoUsagePill({
  used,
  limit,
  label,
  hint,
  className = '',
}: {
  used: number;
  limit: number;
  label: ReactNode;
  hint?: ReactNode;
  /** Extra classes on the pill itself (e.g. `text-sm` vs `text-sm font-medium`). */
  className?: string;
}) {
  const reached = used >= limit;
  return (
    <>
      <div
        className={`text-sm px-3 py-2 rounded-lg ${reached ? 'text-red-300' : 'text-amber-300'} ${className}`}
        style={
          reached
            ? { background: 'rgb(var(--bad-rgb) / 0.15)', border: '1px solid rgb(var(--bad-rgb) / 0.3)' }
            : { background: 'rgba(217, 119, 6, 0.15)', border: '1px solid rgba(217, 119, 6, 0.3)' }
        }
      >
        {label}
      </div>
      {hint && <p className="text-xs text-brand-400 mt-1">{hint}</p>}
    </>
  );
}
