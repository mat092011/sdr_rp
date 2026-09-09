import { useCallback, useId, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

/**
 * Everything the app's `ModePill` and the landing's `MarketingModePill` have to
 * agree on, and nothing they are allowed to disagree on.
 *
 * The two were one component with a `size` prop until 2026-09-02. They were split
 * so each surface can be worked on without the other moving, and the CSS was
 * duplicated deliberately as part of that. This hook is the exception: none of
 * what is below is a design decision. It is four pieces of correctness that were
 * reasoned about once and should not be re-derived, or re-broken, twice.
 *
 * If a pill ever needs interaction this cannot express — a drag, a third option,
 * a gesture — it should stop calling this rather than grow a flag. Walking away
 * from it is meant to be cheap; that is why it returns handlers instead of
 * rendering anything.
 */
export function useModePill<T extends string>(value: T, onChange: (next: T) => void) {
  // Unique per instance. Both pills can be on one page — `/primitives` puts them
  // there on purpose — and two <filter> elements sharing an id is one filter with
  // two owners, so the second one silently wins.
  const lensId = `mode-pill-lens-${useId().replace(/:/g, '')}`;
  const thumbRef = useRef<HTMLSpanElement>(null);
  // True only while the thumb is in flight. The stretch is driven from here
  // rather than baked into the transition because a lens elongating as it travels
  // and settling when it lands is two movements, and CSS alone cannot tell
  // arriving from departing.
  const [moving, setMoving] = useState(false);

  // Load-bearing. Base UI models a toggle group's value as an *array* even when
  // `multiple` is false, and pressing the already-pressed half empties it —
  // correct for a formatting toolbar, wrong for a mode switch, which must always
  // have exactly one half down. An empty array is "pressed the current mode",
  // which is a no-op.
  const onValueChange = useCallback(
    (next: string[]) => {
      const picked = next[0] as T | undefined;
      if (picked === undefined || picked === value) return;
      setMoving(true);
      onChange(picked);
    },
    [value, onChange],
  );

  // Written to CSS variables through the ref rather than through state: this
  // fires on every `pointermove`, and re-rendering React at that rate to move a
  // gradient would be a waste of a frame.
  //
  // CLAMPED, and the clamp is correctness rather than taste. The listener is on
  // the whole pill but the coordinates are the THUMB's, so a pointer on the
  // other half resolves to 100-200% and the highlight flies that far outside the
  // glass it belongs to. A specular highlight that has left its own surface is
  // wrong on any material; it only became visible when the marketing pill put
  // colour underneath it, where the white wash swinging past reads as the blue
  // changing brightness. The bound is a little outside 0-100 on purpose — a real
  // specular does slide partly off an edge at a grazing angle. It just cannot
  // leave.
  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    const box = thumb.getBoundingClientRect();
    const clamp = (v: number) => Math.max(-15, Math.min(115, v));
    thumb.style.setProperty('--sheen-x', `${clamp(((e.clientX - box.left) / box.width) * 100)}%`);
    thumb.style.setProperty('--sheen-y', `${clamp(((e.clientY - box.top) / box.height) * 100)}%`);
  }, []);

  // Only the stretch settles here. Waiting on the slide instead would hold the
  // thumb elongated for the whole journey and then snap it square.
  const onThumbTransitionEnd = useCallback((e: { propertyName: string }) => {
    if (e.propertyName === 'scale') setMoving(false);
  }, []);

  return { lensId, thumbRef, moving, onValueChange, onPointerMove, onThumbTransitionEnd };
}
