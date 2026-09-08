import { Fragment, type ReactNode } from 'react';
import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle as BaseToggle } from '@base-ui/react/toggle';
import { MODE_PILL_LENS } from './modePillLens';
import { useModePill } from './useModePill';

/**
 * The Train ⇄ Agent switch **inside the product** (roadmap §8, decision 12), in
 * glass. Sized for the 64px app header and for nothing else.
 *
 * **Frozen 2026-09-02.** This is the settled in-app version. It used to carry a
 * `size` prop with a `hero` variant that the landing wore; that half moved to
 * `features/landing/components/MarketingModePill.tsx` so the two surfaces can be
 * worked on separately. They share `useModePill` (correctness) and the lens map
 * (physics) and nothing else — see that file's header before merging them back.
 *
 * **Why it is not the `ToggleGroup` skin.** That primitive is also worn by the
 * dashboard's period filter and the history page's vote filter, where a lens
 * sliding under "7d / 30d / 90d" would be nonsense. Base UI's group is still
 * underneath — single tab stop, roving tabindex, arrow keys.
 *
 * **Presentational on purpose.** It holds no mode state, so the app header can
 * drive it from `ModeContext` without this file knowing what a mode is.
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
 * 3. **Sheen** — a highlight that tracks the pointer across the control.
 * 4. **Gloss** — the static caustic pooled in the upper half, in CSS.
 *
 * Everything above the refraction layer works in every supported browser.
 */

/** Displacement in pixels at the map's strongest deflection. */
const LENS_SCALE = 9;
/**
 * How far apart the three channels are sampled, in pixels of displacement.
 * Real dispersion is a fraction of a percent of the deflection; this is a fifth
 * of it, which is the bargain a lens on a 32px control has to make — the physical
 * figure at this size rounds to nothing.
 */
const CHROMA_SPREAD = 1.1;

/** R, G and B taken one from each displacement pass, then screened back together. */
const CHANNEL_MATRIX = {
  r: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
  g: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
  b: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
} as const;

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
  className,
}: {
  value: T;
  onChange: (next: T) => void;
  /** Exactly two. The thumb is half the track wide; a third half is a different object. */
  options: readonly [ModePillOption<T>, ModePillOption<T>];
  label: string;
  className?: string;
}) {
  const { lensId, thumbRef, moving, onValueChange, onPointerMove, onThumbTransitionEnd } =
    useModePill(value, onChange);
  const atEnd = options.findIndex((o) => o.value === value) === 1;

  return (
    <BaseToggleGroup
      value={[value]}
      onValueChange={onValueChange}
      onPointerMove={onPointerMove}
      aria-label={label}
      className={['mode-pill', className ?? ''].join(' ')}
    >
      {/* Off-canvas by CSS, not by `display:none` — a hidden filter is not applied. */}
      <svg className="mode-pill-defs" aria-hidden="true" focusable="false">
        {/* The four region attributes are the difference between a lens and a
            decoration, and they were missing here for as long as this file has
            existed. Chromium will not resolve an `feImage` inside a
            `backdrop-filter` unless both the filter region and the image are
            pinned to the element's own box; with the defaults the map is never
            composited and the displacement does nothing at all. Proved on a ruled
            ground at `scale="60"`, which moved not one pixel — and invisible until
            then because the pill has only ever stood on flat fills, where a lens
            over one colour and a lens over nothing produce the same picture. */}
        <filter id={lensId} colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
          <feImage
            href={MODE_PILL_LENS}
            x="0"
            y="0"
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            result="map"
          />
          {/* Three passes, one per channel, at three scales — dispersion, from
              reactbits' GlassSurface. A denser medium has a different refractive
              index per wavelength, so the rim splits what it bends instead of
              merely moving it. `screen` is exactly addition here, because each
              pass has been reduced to a single channel with zeroes in the other
              two; it reassembles the pixel rather than compositing three pictures.

              `scale` is how many pixels the map's strongest deflection is worth.
              Small on purpose: past ~10 the rim stops reading as glass and starts
              reading as a bug in the page behind it. */}
          {(['r', 'g', 'b'] as const).map((ch, i) => (
            <Fragment key={ch}>
              <feDisplacementMap
                in="SourceGraphic"
                in2="map"
                scale={LENS_SCALE + (i - 1) * CHROMA_SPREAD}
                xChannelSelector="R"
                yChannelSelector="G"
                result={`d${ch}`}
              />
              <feColorMatrix in={`d${ch}`} type="matrix" values={CHANNEL_MATRIX[ch]} result={ch} />
            </Fragment>
          ))}
          <feBlend in="r" in2="g" mode="screen" result="rg" />
          <feBlend in="rg" in2="b" mode="screen" result="split" />
          {/* Half a pixel. Three passes resample the backdrop on three grids, and
              where the bend is steep they land on different pixel boundaries and
              stipple; this is below the fringe's own width, so the colour survives
              and the stair-stepping does not. */}
          <feGaussianBlur in="split" stdDeviation="0.5" />
        </filter>
      </svg>

      <span
        ref={thumbRef}
        aria-hidden="true"
        className="mode-pill-thumb"
        data-side={atEnd ? 'end' : 'start'}
        data-moving={moving ? '' : undefined}
        onTransitionEnd={onThumbTransitionEnd}
      >
        {/* Inline rather than in the stylesheet because the filter id is per
            instance. An engine that will not take `url()` here drops the
            declaration and this element becomes an invisible no-op, which is
            exactly the fallback we want. */}
        {/* The frost rides here rather than on the thumb, and that move is the
            second half of the fix above: an element with a `backdrop-filter`
            becomes a BACKDROP ROOT, so the thumb's own `blur(6px)` left this layer
            sampling an empty buffer even once the filter resolved. One pixel of
            blur, not six — a blur averages neighbouring pixels and the three
            channels are only distinguishable while those pixels still differ. */}
        <span
          className="mode-pill-refract"
          style={{ backdropFilter: `url(#${lensId}) blur(1px) saturate(1.5)` }}
        />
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
