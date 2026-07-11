import type { ReactNode } from 'react';

/** Centered empty-state block ("No X yet"). */
export function EmptyState({
  message,
  icon,
  action,
  className = '',
}: {
  message: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center justify-center text-center py-16 gap-3 ${className}`}>
      {icon}
      <p className="text-sm text-content-muted">{message}</p>
      {action}
    </div>
  );
}
