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
  // `font-${weight}` would be invisible to Tailwind's scanner, which reads source
  // text and never sees an interpolated class name. It happened to render because
  // both weights are emitted from literal uses elsewhere in the app — a coupling
  // that breaks the moment those uses go away.
  const weightClass = weight === 'semibold' ? 'font-semibold' : 'font-medium';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-pill text-xs ${weightClass} ${className}`}>
      {children}
    </span>
  );
}
