import type { ReactNode } from 'react';

/**
 * Base pill badge. Centralises the
 * `inline-flex items-center px-2 py-0.5 rounded-full text-xs` shape repeated
 * across Role/Plan/Status badges. Pass colour utility classes via `className`.
 */
export function Badge({
  children,
  className = '',
  weight = 'medium',
}: {
  children: ReactNode;
  className?: string;
  weight?: 'medium' | 'semibold';
}) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-${weight} ${className}`}>
      {children}
    </span>
  );
}
