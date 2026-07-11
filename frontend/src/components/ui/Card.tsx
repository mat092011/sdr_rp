import type { CSSProperties, ReactNode } from 'react';
import { cardClass } from '../../lib/styles';

/** Glassmorphism card wrapper. Replaces the duplicated inline CARD_STYLE. */
export function Card({
  children,
  className = '',
  style,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
}) {
  return (
    <div className={`${cardClass} ${className}`} style={style} onClick={onClick}>
      {children}
    </div>
  );
}
