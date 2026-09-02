import { useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle as BaseToggle } from '@base-ui/react/toggle';
import { MODE_PILL_LENS } from './modePillLens';

/**
 * The Train ⇄ Agent switch (roadmap §8, decision 12), in glass.
 *
 * **Why it is not the `ToggleGroup` skin.** That primitive is also worn by the
 * dashboard's period filter and the history page's vote filter, where a lens
 * sliding under "7d / 30d / 90d" would be nonsense. Base UI's group is still
 * underneath — single tab stop, roving tabindex, arrow keys — and the
 * empty-array guard below is the same one `ModeToggle` carries, because Base UI
 * models a toggle group's value as an array even when `multiple` is false and
 * pressing the pressed half empties it.
 *
 * **Presentational on purpose.** It holds no mode state, so the app header can
 * drive it from `ModeContext` while the landing's showcase drives it from local
 * state and the two cannot drift — which is decision 12's actual requirement.
 *
 * ## The glass
 *
 * Four layers, because one blurred rectangle is glassmorphism and this is meant
 * to be a lens. In back-to-front order:
 *
 * 1. **Refraction** — `backdrop-filter: url(#…)` against a displacement map
 *    derived from Snell's law (see `scripts/gen-lens-map.ts`). This is the layer
 *    that bends what is behind the thumb instead of averaging it, and it is the
 *    only part of the effect a blur cannot fake at any radius. **Chromium only:**
 *    Safari and Firefox support `filter: url()` but not `url()` inside
 *    `backdrop-filter`, and drop the declaration. That is why it is its own
 *    element and why the thumb's own blur lives in CSS — when this layer does
 *    nothing, the rest of the material is untouched.
 * 2. **Rim** — a conic specular ring, bright where the light is and dim opposite,
 *    carrying a warm fringe on one flank and a cool one on the other. Real glass
 *    disperses; a uniform 1px border is the thing that reads as a chip.
 * 3. **Sheen** — a highlight that tracks the pointer across the control. Written
 *    to CSS variables through a ref rather than through state: it fires on every
 *    `pointermove` and re-rendering React at that rate to move a gradient would
 *    be a waste of a frame.
 * 4. **Gloss** — the static caustic pooled in the upper half, in CSS.
 *
 * Everything above the refraction layer works in every supported browser.
 */

export interface ModePillOption<T extends string> {
  value: T;
  label: string;
  /** A second cue beside the word, never instead of it (`STITCH_BRIEF.md` §7). */
  icon?: ReactNode;
}

export function ModePill<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'control',
  className,
}: {
  value: T;
  onChange: (next: T) => void;
  /** Exactly two. The thumb is half the track wide; a third half is a different object. */
  options: readonly [ModePillOption<T>, ModePillOption<T>];
  label: string;
  /**
   * `control` sits in a 64px header. `hero` is the landing's, sized off the
   * reference by proportion — about as tall as the headline's own font size —
   * so it reads as an object on the page rather than as a control in a bar.
   * Four CSS variables apart; the material is identical.
   */
  size?: 'control' | 'hero';
  className?: string;
}) {
  // Unique per instance: the header's pill and the showcase's pill can be on one
  // page, and two <filter> elements sharing an id is one filter with two owners.
  const lensId = `mode-pill-lens-${useId().replace(/:/g, '')}`;
  const thumbRef = useRef<HTMLSpanElement>(null);
  // True only while the thumb is in flight. The stretch is applied from here
  // rather than baked into the transition because a lens elongating as it travels
  // and settling when it lands is two movements, and CSS alone cannot tell
  // arriving from departing.
  const [moving, setMoving] = useState(false);
  const atEnd = options.findIndex((o) => o.value === value) === 1;

  return (
    <BaseToggleGroup
      value={[value]}
      onValueChange={(next) => {
        const picked = next[0] as T | undefined;
        if (picked === undefined || picked === value) return;
        setMoving(true);
        onChange(picked);
      }}
      onPointerMove={(e) => {
        const thumb = thumbRef.current;
        if (!thumb) return;
        const box = thumb.getBoundingClientRect();
        thumb.style.setProperty('--sheen-x', `${((e.clientX - box.left) / box.width) * 100}%`);
        thumb.style.setProperty('--sheen-y', `${((e.clientY - box.top) / box.height) * 100}%`);
      }}
      aria-label={label}
      data-size={size}
      className={['mode-pill', className ?? ''].join(' ')}
    >
      {/* Off-canvas by CSS, not by `display:none` — a hidden filter is not applied. */}
      <svg className="mode-pill-defs" aria-hidden="true" focusable="false">
        <filter id={lensId} colorInterpolationFilters="sRGB">
          <feImage href={MODE_PILL_LENS} preserveAspectRatio="none" result="map" />
          {/* `scale` is how many pixels the map's strongest deflection is worth.
              Small on purpose: past ~10 the rim stops reading as glass and starts
              reading as a bug in the page behind it. */}
          <feDisplacementMap in="SourceGraphic" in2="map" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>

      <span
        ref={thumbRef}
        aria-hidden="true"
        className="mode-pill-thumb"
        data-side={atEnd ? 'end' : 'start'}
        data-moving={moving ? '' : undefined}
        // Only the stretch settles here. Waiting on the slide instead would hold
        // the thumb elongated for the whole journey and then snap it square.
        onTransitionEnd={(e) => {
          if (e.propertyName === 'scale') setMoving(false);
        }}
      >
        {/* Inline rather than in the stylesheet because the filter id is per
            instance. An engine that will not take `url()` here drops the
            declaration and this element becomes an invisible no-op, which is
            exactly the fallback we want. */}
        <span className="mode-pill-refract" style={{ backdropFilter: `url(#${lensId})` }} />
        <span className="mode-pill-rim" />
        <span className="mode-pill-sheen" />
      </span>

      {options.map((option) => (
        <BaseToggle key={option.value} value={option.value} className="mode-pill-item">
          {option.icon}
          {option.label}
        </BaseToggle>
      ))}
    </BaseToggleGroup>
  );
}
