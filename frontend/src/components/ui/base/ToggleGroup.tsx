import { useEffect, useRef, useState } from 'react';
import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle as BaseToggle } from '@base-ui/react/toggle';

/**
 * Skinned Base UI toggle group — the dashboard's activity range and the generate
 * history's vote filter.
 *
 * Roving tabindex and arrow-key movement come from Base UI; the group is one tab
 * stop, which is what makes it a segmented control rather than N separate
 * buttons.
 *
 * **The pressed state is a thumb that slides**, sharing its material with
 * `ModePill` through the `--pill-*` tokens rather than restating it — the pill
 * is the object, this is furniture cut from the same stock, and neither can
 * drift from the other without the token moving. What this deliberately does not
 * take is the pill's showpiece layers: no refraction, no grain, no pointer
 * sheen, no squash on travel. Those are what make the mode switch the one glass
 * object in the product, and spending them on a "7d / 30d / All" filter would
 * spend the argument for them too.
 *
 * **Why the thumb is measured rather than computed.** `ModePill` is two equal
 * halves by design, so its thumb is half the track wide and moves by exactly its
 * own width — no measurement, no layout read. This control cannot borrow that:
 * it takes any number of items, they are sized by their labels, and those labels
 * are translated. German's "Ohne Bewertung" against English's "All" in the same
 * group is a four-to-one ratio, so equal columns would size the whole control to
 * the longest word in the longest locale. It reads the pressed item's own box
 * instead, which also means the thumb follows correctly when the group wraps to
 * a second line — `top` is part of what is copied, not just `left`.
 *
 * The two are therefore separate mechanisms on purpose, and the distinction is
 * fixed geometry versus content geometry rather than an accident of who was
 * written first.
 */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function ToggleGroup(props: BaseToggleGroup.Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  // True only while the thumb is in flight, which is what the stretch keys off.
  // Set from the measurement rather than from a click handler, so it also fires
  // when the value is changed from the keyboard or from outside the component.
  const [moving, setMoving] = useState(false);
  const previous = useRef<Box | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const measure = () => {
      const pressed = el.querySelector<HTMLElement>('[data-pressed]');
      // No pressed item is a real state, not an error: Base UI hands back an
      // empty array when you press the pressed one, and a group whose consumer
      // allows that has nothing for the thumb to sit on. It fades out.
      const next = pressed
        ? { x: pressed.offsetLeft, y: pressed.offsetTop, w: pressed.offsetWidth, h: pressed.offsetHeight }
        : null;
      // A resize moves the box without the thumb travelling anywhere, and
      // stretching for that would make the control twitch whenever the window
      // does. Only a change of item counts as travel.
      const prev = previous.current;
      if (prev && next && (prev.x !== next.x || prev.w !== next.w)) setMoving(true);
      previous.current = next;
      setBox(next);
    };
    measure();

    // Attributes rather than props: this works for controlled and uncontrolled
    // groups alike, and `data-pressed` is the thing that actually decides where
    // the thumb goes. Resize covers a locale swap, a font landing late, and the
    // group reflowing to a second line.
    const mo = new MutationObserver(measure);
    mo.observe(el, { attributes: true, attributeFilter: ['data-pressed'], subtree: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);

    return () => {
      mo.disconnect();
      ro.disconnect();
    };
  }, []);

  return (
    <BaseToggleGroup
      {...props}
      ref={ref}
      className={['toggle-pill', props.className ?? ''].join(' ')}
    >
      <span
        aria-hidden="true"
        className="toggle-pill-thumb"
        // `data-ready` withholds the transition until the first measurement, so
        // the thumb appears where it belongs instead of flying in from the
        // corner on mount.
        data-ready={box ? '' : undefined}
        data-moving={moving ? '' : undefined}
        // Only the stretch settles here. Waiting on the slide instead would hold
        // the thumb elongated for the whole journey and then snap it square.
        onTransitionEnd={(e) => {
          if (e.propertyName === 'scale') setMoving(false);
        }}
        style={
          box
            ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }
            : undefined
        }
      />
      {props.children}
    </BaseToggleGroup>
  );
}

export function ToggleGroupItem(props: BaseToggle.Props) {
  return (
    <BaseToggle
      {...props}
      className={['toggle-pill-item', props.className ?? ''].join(' ')}
    />
  );
}
