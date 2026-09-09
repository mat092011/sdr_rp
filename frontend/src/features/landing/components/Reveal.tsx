import { Children, isValidElement, useEffect, useRef, useState } from 'react';
import type { ElementType, ReactElement } from 'react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

type Direction = 'up' | 'down' | 'left' | 'right' | 'none';

interface RevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  direction?: Direction;
  distance?: number;
  /** Milliseconds. Omitted, it uses `--dur-entrance` rather than a number,
   *  so the scroll reveal moves with the scale instead of alongside it. */
  duration?: number;
  as?: ElementType;
  style?: React.CSSProperties;
}

function offset(direction: Direction, distance: number): string {
  switch (direction) {
    case 'up': return `translateY(${distance}px)`;
    case 'down': return `translateY(-${distance}px)`;
    case 'left': return `translateX(${distance}px)`;
    case 'right': return `translateX(-${distance}px)`;
    default: return 'none';
  }
}

export function Reveal({
  children,
  delay = 0,
  className = '',
  direction = 'up',
  distance = 28,
  duration,
  as: Tag = 'div',
  style,
}: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const reduced = usePrefersReducedMotion();
  const dur = duration == null ? 'var(--dur-entrance)' : `${duration}ms`;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); obs.disconnect(); }
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const shown = visible || reduced;

  return (
    <Tag
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ref={ref as any}
      // Hook for the no-JS stylesheet the prerender injects: without JS the
      // IntersectionObserver never fires and this content would stay at opacity 0.
      data-reveal=""
      className={className}
      style={{
        opacity: shown ? 1 : 0,
        transform: shown ? 'none' : offset(direction, distance),
        transition: reduced
          ? 'none'
          : `opacity ${dur} var(--ease-out-expo) ${delay}ms, transform ${dur} var(--ease-out-expo) ${delay}ms`,
        willChange: 'opacity, transform',
        ...style,
      }}
    >
      {children}
    </Tag>
  );
}

interface RevealGroupProps {
  children: React.ReactNode;
  stagger?: number;
  baseDelay?: number;
  direction?: Direction;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Wraps each direct child in a <Reveal> with an incrementing delay so a row
 * or grid of elements animates in sequence without hand-passing delay props.
 */
export function RevealGroup({
  children,
  stagger = 90,
  baseDelay = 0,
  direction = 'up',
  className,
  style,
}: RevealGroupProps) {
  return (
    <div className={className} style={style}>
      {Children.map(children, (child, i) => {
        if (!isValidElement(child)) return child;
        return (
          <Reveal delay={baseDelay + i * stagger} direction={direction}>
            {child as ReactElement}
          </Reveal>
        );
      })}
    </div>
  );
}
