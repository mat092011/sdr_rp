import { useRef } from 'react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

interface MagneticButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  strength?: number;
  type?: 'button' | 'submit';
  'aria-label'?: string;
}

/**
 * A button that subtly leans toward the cursor (rAF-batched transform).
 * Disabled on touch devices and under prefers-reduced-motion so it never
 * fights accessibility or wastes work where there is no pointer.
 */
export function MagneticButton({
  children,
  onClick,
  className = '',
  strength = 6,
  type = 'button',
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const raf = useRef(0);
  const reduced = usePrefersReducedMotion();

  const enabled =
    !reduced &&
    typeof window !== 'undefined' &&
    !window.matchMedia('(hover: none)').matches;

  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * strength * 2;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * strength * 2;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    });
  };

  const reset = () => {
    if (!enabled) return;
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.transform = 'translate3d(0, 0, 0)';
    });
  };

  return (
    <button
      ref={ref}
      type={type}
      onClick={onClick}
      onPointerMove={onMove}
      onPointerLeave={reset}
      className={className}
      {...rest}
    >
      {children}
    </button>
  );
}
