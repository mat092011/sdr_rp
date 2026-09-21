import type { ReactNode } from 'react';
import { Dialog } from './base';

type Size = 'sm' | 'md' | 'lg' | 'xl';

/**
 * Inline rather than `max-w-*` classes, because `Dialog.Popup` already carries
 * one. Two utilities setting the same property are resolved by their order in
 * the generated stylesheet, not by the order they appear in the class string,
 * so `max-w-sm` passed here would sometimes lose to the skin's `max-w-md` and
 * the size prop would silently do nothing.
 */
const SIZES: Record<Size, string> = {
  sm: '24rem',
  md: '28rem',
  lg: '32rem',
  // Wide enough for a table rather than a form. Added for the tenant users
  // dialog, whose table has a 640px minimum before it starts scrolling
  // horizontally inside a card that would otherwise be narrower than its content.
  xl: '48rem',
};

/**
 * Overlay + card + close button + optional title/subtitle + optional footer.
 * The eight hand-rolled modal wrappers were consolidated into this one, and its
 * eleven call sites still pass exactly the props they always did.
 *
 * What changed in Phase 2 is everything underneath. This used to close on Esc
 * and on an overlay click and that was the whole of it: no portal, no focus
 * trap, no focus restore, no `role="dialog"`, nothing hiding the page behind it,
 * no scroll lock — which, because every dialog in the product routes through
 * here, was the behaviour of every dialog in the product. All of it is Base UI's
 * default now (roadmap §4.1, decision 8).
 *
 * One correction to how §4.1 describes it: Base UI does not set `aria-modal`.
 * It marks the portal's siblings `aria-hidden` + `inert`, which is the stronger
 * form — `aria-modal` asks assistive tech to ignore the rest of the page, while
 * `inert` also takes it out of the tab ring and stops pointer events reaching
 * it. Pinned in `__tests__/shellDialogs.test.tsx`.
 *
 * The prop API was kept deliberately rather than recomposing eleven screens on
 * `Dialog`'s parts: those screens are redesigned in Phases 3–5 anyway, and the
 * adoption rule migrates a component's markup when its own phase arrives. This
 * is the accessibility, not the markup.
 *
 * Callers mount it conditionally (`{isOpen && <Modal …/>}`), so `open` is
 * constant and closing is an unmount. The cost is that the exit animation never
 * plays; there was no exit animation before either.
 */
export function Modal({
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  zIndex = 60,
}: {
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: Size;
  zIndex?: number;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop style={{ zIndex }} />
        <Dialog.Popup
          className="flex max-h-[85vh] flex-col"
          style={{ zIndex, maxWidth: SIZES[size] }}
        >
          {(title || subtitle) && (
            <div className="mb-4 flex shrink-0 items-start justify-between gap-4">
              <div className="min-w-0">
                {title && <Dialog.Title>{title}</Dialog.Title>}
                {subtitle && <Dialog.Description>{subtitle}</Dialog.Description>}
              </div>
              <Dialog.Close
                aria-label="Close"
                className="shrink-0 text-content-muted transition-colors hover:text-content-primary"
              >
                <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </Dialog.Close>
            </div>
          )}
          {/* min-h-0 lets this shrink below its content height, which is what makes it scroll
              instead of pushing the card past the viewport. */}
          <div className="min-h-0 overflow-y-auto">{children}</div>
          {footer && <div className="mt-6 flex shrink-0 gap-3">{footer}</div>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
