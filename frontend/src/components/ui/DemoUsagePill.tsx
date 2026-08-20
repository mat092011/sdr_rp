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
        className={`text-sm px-3 py-2 rounded-control border ${
          reached
            ? 'bg-danger-surface border-danger-border text-danger-on'
            : 'bg-warning-surface border-warning-border text-warning-on'
        } ${className}`}
      >
        {label}
      </div>
      {hint && <p className="text-xs text-brand mt-1">{hint}</p>}
    </>
  );
}
