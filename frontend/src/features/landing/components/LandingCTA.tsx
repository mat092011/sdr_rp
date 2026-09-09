import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';

/**
 * Marketing CTA used on the public Platform/Pricing pages.
 *
 * Pass `to` for anything that points at another public page — a crawler cannot
 * follow an onClick, and those links are how the landing pages pass authority to
 * each other. `onClick` stays for actions (scroll, sign-in) that have no URL.
 *
 * It used to carry its own fill, its own padding and a pair of `onMouseEnter` /
 * `onMouseLeave` handlers that wrote `style.transform` and `style.boxShadow` by
 * hand. All of that is `.mkt-btn*` now. Two things were given up deliberately in
 * the swap: the glow, because this system separates surfaces by lightness and a
 * `0 0 40px` bloom is elevation under another name; and the 2px hover lift, for
 * the same reason — the shared recipe darkens instead. What is left is the only
 * thing this component was ever really for, which is choosing between a `Link`
 * and a `button` on whether the destination has a URL.
 */
export function LandingCTA({
  onClick,
  to,
  variant = 'primary',
  children,
}: {
  onClick?: () => void;
  to?: string;
  variant?: 'primary' | 'secondary';
  children: ReactNode;
}) {
  const className = `mkt-btn ${variant === 'primary' ? 'mkt-btn-primary' : 'mkt-btn-ghost'}`;

  if (to) {
    return (
      <Link to={to} onClick={onClick} className={className}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      {children}
    </button>
  );
}
