import { ScrollArea as BaseScrollArea } from '@base-ui/react/scroll-area';
import type { ReactNode } from 'react';

/**
 * Skinned Base UI scroll area — the sidebar's scroll region (§2.3).
 *
 * Wrapped rather than exposed part-by-part like the other primitives here: the
 * five parts always appear in the same arrangement, and getting them out of
 * order silently produces a region that does not scroll. There is nothing to
 * vary except the content.
 *
 * The app already styles `::-webkit-scrollbar` globally, which Firefox ignores
 * and which cannot be positioned; this gives the same scrollbar everywhere.
 */
export function ScrollArea({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <BaseScrollArea.Root className={`overflow-hidden ${className}`}>
      <BaseScrollArea.Viewport className="h-full overscroll-contain">
        {children}
      </BaseScrollArea.Viewport>
      <BaseScrollArea.Scrollbar
        orientation="vertical"
        className={[
          'flex w-1.5 justify-center p-px',
          'opacity-0 transition-opacity delay-300 duration-300',
          'data-[hovering]:opacity-100 data-[hovering]:delay-0',
          'data-[scrolling]:opacity-100 data-[scrolling]:delay-0',
        ].join(' ')}
      >
        <BaseScrollArea.Thumb className="w-full rounded-pill bg-brand/40" />
      </BaseScrollArea.Scrollbar>
    </BaseScrollArea.Root>
  );
}
