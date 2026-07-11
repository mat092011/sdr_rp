import type { CSSProperties, ReactNode } from 'react';
import { BRAND_GRADIENT } from '../../lib/styles';

const REP_STYLE: CSSProperties = {
  background: BRAND_GRADIENT,
  color: '#fff',
  borderTopRightRadius: 4,
};

const PROSPECT_STYLE: CSSProperties = {
  background: 'rgb(var(--brand-rgb) / 0.12)',
  border: '1px solid rgb(var(--brand-rgb) / 0.2)',
  color: 'rgb(var(--text-secondary))',
  borderTopLeftRadius: 4,
};

/** Chat bubble for the call simulator transcript. Rep = gradient, prospect = glass. */
export function MessageBubble({
  role,
  children,
  className = '',
}: {
  role: 'rep' | 'prospect';
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed ${className}`}
      style={role === 'rep' ? REP_STYLE : PROSPECT_STYLE}
    >
      {children}
    </div>
  );
}
