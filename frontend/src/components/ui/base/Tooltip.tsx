import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import type { ReactElement, ReactNode } from 'react';

/**
 * Skinned Base UI tooltip — the activity-calendar day cells (§2.4 item 3) and the connection-state
 * indicator on the phone screen (§2.4 item 5).
 *
 * Wrapped rather than exposed part-by-part, because unlike `Menu` there is nothing to vary: every
 * tooltip in the product is one trigger and one small block of text, and the five-part arrangement
 * has exactly one correct order.
 *
 * The trigger renders *through* its child via `render`, so the calendar's active cells stay plain
 * `<button>`s rather than each gaining a wrapper element — a few hundred extra spans inside a grid
 * is a measurable layout cost for nothing. That is also why `children` is a `ReactElement` here and
 * not a `ReactNode`: `render` needs exactly one element to merge its props into.
 */

/**
 * Shares one open/close timer across the tooltips inside it, which is what makes a grid of them
 * scannable: only the first cell you hover pays the delay, and sweeping across a fortnight then
 * reads continuously instead of as fourteen separate hover-and-waits.
 *
 * 120ms rather than Base UI's 600 default. A day cell is a scanning surface, and by the time a
 * deliberate-feeling delay has elapsed the pointer has usually moved on.
 */
export function TooltipProvider({ children, delay = 120 }: { children: ReactNode; delay?: number }) {
  return <BaseTooltip.Provider delay={delay}>{children}</BaseTooltip.Provider>;
}

export function Tooltip({
  content,
  children,
  side = 'top',
}: {
  content: ReactNode;
  children: ReactElement;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={6} className="z-50">
          <BaseTooltip.Popup
            className={[
              'max-w-56 rounded-control px-2.5 py-1.5',
              'bg-surface-card border border-brand-border shadow-popover',
              'text-caption text-content-primary',
              'transition-[opacity,scale] duration-100 origin-[var(--transform-origin)]',
              'data-[starting-style]:opacity-0 data-[starting-style]:scale-95',
              'data-[ending-style]:opacity-0 data-[ending-style]:scale-95',
            ].join(' ')}
          >
            {content}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}
