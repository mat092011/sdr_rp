import { Fragment, type ReactNode } from 'react';
import { ToggleGroup as BaseToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle as BaseToggle } from '@base-ui/react/toggle';
import { MODE_PILL_LENS } from '../../../components/ui/modePillLens';
import { useModePill } from '../../../components/ui/useModePill';

/**
 * The Train ⇄ Agent switch **on the marketing surface**.
 *
 * Split from `components/ui/ModePill.tsx` on 2026-09-02. Until then one component
 * served both surfaces through a `size` prop, and every change to the landing's
 * pill was a change to the one in the app header. It shipped as an exact copy of
 * that `hero` variant, and has diverged once since:
 *
 * - **The labels got a light direction.** Everything else in this object is lit —
 *   the track is a groove, the thumb is a lens with a caustic, the rim splits
 *   what it bends — and the words were flat ink laid over all of it. Each word is
 *   now two copies: the readable one, which holds the colour and the contrast and
 *   takes only shadows, and a wash clipped to the same glyphs and run through the
 *   lens, which holds the face gradient and the refraction. The app pill did not
 *   get this, which is the split doing its job.
 * - **A lamp inside the lens.** Everything the object had was one white key from
 *   overhead, holding still. There is now a second source, and it lives in the
 *   selected half rather than on the pill's edge: it fills the glass blue at the
 *   cap it stands against, escapes past that cap onto the page, and goes dark at
 *   the far end because the track is in front of it. That occlusion is the
 *   effect, not a side effect — a lamp in a housing is exactly a light you can
 *   only see part of. It travels on the thumb's own duration and easing, so the
 *   lens and the glow land on the same frame.
 *
 *   This replaced a beam that rode the outer border on `border-beam`'s (MIT)
 *   masked-ring technique. Replaced rather than joined, and the reason is the
 *   one this component keeps arriving at: two light sources on one object is how
 *   a lit thing turns back into a drawn thing. Two consequences worth knowing
 *   before reaching for the old code in git. The falloff is now four `box-shadow`
 *   stops on one element instead of four blurred masked pseudos — same
 *   discipline, each wider, softer and dimmer than the last, one paint instead
 *   of four rasters — because a ring needed a conic in a mask and a blob does
 *   not. And `hue-rotate`, which was rejected for the beam because it re-gelled
 *   the whole arc at once, is correct here: a lamp IS one source, so shifting all
 *   of it together is what a changing colour temperature looks like. Only the
 *   lamp breathes; a surface that brightens and dims is an object flickering.
 * - **A liquid silhouette.** The split-layer architecture from `liquid-gooey`
 *   (MIT): a goo-filtered shape rides behind the lens, stretches a third again
 *   its length as the thumb leaves, and is gone inside 180ms — its own timeline,
 *   not the in-flight flag's, which is what stopped it hanging off a lens that
 *   had already parked. The lens cannot deform like
 *   that — its displacement map would shear and its label would ride a bent
 *   plate — and it cannot be inside the filter at all, because a filtered
 *   ancestor is a backdrop root and the refraction would have nothing to sample.
 *   Their goo MERGE is not taken; the reason is in the filter's own comment.
 * - **A ground to stand on.** A soft spill under the pill, and it makes a claim
 *   the other divergences do not: that there is a surface here. It is not a
 *   mirror and cannot be — `element()`, the only way to reflect live DOM, ships
 *   in Firefox alone — so it is the silhouette and the lamp, flipped and faded,
 *   which is all a reflection of a control this size ever resolves to anyway.
 *   The one thing to know before reusing this pill: it assumes the ground under
 *   it is flat. Over a photograph or a busy section it has to be switched off.
 *
 * **Three things are shared, and they are all deliberate:**
 *
 * - `useModePill` — the empty-array guard, the in-flight flag, the pointer-sheen
 *   writer. Correctness, not design. Stop calling it rather than adding a flag to
 *   it if this pill ever needs interaction it cannot express.
 * - `MODE_PILL_LENS` — a displacement map generated from Snell's law. Physics.
 *   Two copies of it would not be two designs, just two files.
 * - `--pill-grain` — texture, theme-invariant, and a 400-character data URI. It
 *   composites through `soft-light` and takes its polarity from whatever is
 *   underneath, so one token genuinely serves both.
 *
 * **Everything visual is this file's own.** The class prefix is `mkt-mode-pill`
 * and the tokens are `--mkt-pill-*`, declared once with fixed values rather than
 * re-cut per theme (§8 decision 16) — the marketing surface is pinned light, so a
 * theme-swapped recipe here would only ever resolve one way and the second half
 * would be dead code that looked live.
 *
 * **Why it lives in `features/landing/` but its CSS does not.** `landing.css` is
 * imported by `LandingPage.tsx` alone; `.mkt-btn` spent one build in there where
 * four of five marketing routes could not see it. The stylesheet block sits in
 * `index.css` beside the app pill's, which is also what makes the divergence
 * legible — the two recipes are readable against each other in one file.
 */

export interface MarketingModePillOption<T extends string> {
  value: T;
  label: string;
  /** A second cue beside the word, never instead of it (`STITCH_BRIEF.md` §7). */
  icon?: ReactNode;
}

/**
 * Which refraction the thumb runs.
 *
 * `snell` is the shipped lens: one displacement pass at 8px, the map straight off
 * `gen-lens-map.ts`, achromatic. `chroma` is the reactbits **GlassSurface**
 * adaptation — the backdrop is displaced three times at three scales and the red,
 * green and blue channels are taken one from each pass, so the rim splits what it
 * bends instead of merely moving it.
 *
 * That is dispersion, and it is the one part of glass this pill was still
 * painting rather than computing. The warm and cool flanks on `.mkt-mode-pill-rim`
 * are a conic gradient — a drawing OF dispersion, laid on the rim by hand, in
 * fixed places, indifferent to what is behind the lens. Here the fringe is
 * produced by the same map that does the bending: it appears where the bend is
 * strong, points the way the bend points, and takes its colour from the backdrop,
 * because a real medium has a different refractive index per wavelength and
 * therefore three slightly different displacements rather than one.
 *
 * What is NOT taken from GlassSurface is its map. Theirs is built at runtime from
 * two crossed linear gradients differenced together, with a blurred rect knocked
 * out of the middle — a plausible-looking ramp, and it has to be regenerated on
 * every resize through a `ResizeObserver`. This one already has a map derived from
 * Snell's law at a real interface, and it is static, 3 KB, and stretched to any
 * size by `feImage`. Swapping a computed surface for an eyeballed one to import an
 * effect that only needs the *sampling* to change would be the trade backwards.
 */
export type MarketingModePillLens = 'snell' | 'chroma';

/** Displacement in pixels at the map's strongest deflection, per lens. */
const LENS_SCALE: Record<MarketingModePillLens, number> = { snell: 8, chroma: 13 };

/**
 * How far apart the three channels are sampled, in pixels of displacement.
 *
 * Real dispersion is a fraction of a percent of the deflection; this is 20% of
 * it, which is the usual bargain a lens on a 40px control has to make — the
 * physical figure at this size rounds to nothing. The ceiling is set by the base:
 * past about a fifth of it the three channels stop overlapping and the fringe
 * separates into three ghosts of the same edge.
 */
const CHROMA_SPREAD = 2.6;

/** R, G and B taken one from each displacement pass, then screened back together. */
const CHANNEL_MATRIX = {
  r: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
  g: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
  b: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
} as const;

export function MarketingModePill<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  lens = 'snell',
}: {
  value: T;
  onChange: (next: T) => void;
  /** Exactly two. The thumb is half the track wide; a third half is a different object. */
  options: readonly [MarketingModePillOption<T>, MarketingModePillOption<T>];
  label: string;
  className?: string;
  lens?: MarketingModePillLens;
}) {
  const { lensId, thumbRef, moving, onValueChange, onPointerMove, onThumbTransitionEnd } =
    useModePill(value, onChange);
  // The same map at a fraction of the throw. The thumb bends a whole backdrop and
  // can afford 7; a word is 17px tall, and anything past ~1.5px of displacement
  // stops reading as glass and starts reading as a font rendering fault.
  const labelLensId = `${lensId}-label`;
  const gooId = `${lensId}-goo`;
  const atEnd = options.findIndex((o) => o.value === value) === 1;

  return (
    <BaseToggleGroup
      value={[value]}
      onValueChange={onValueChange}
      onPointerMove={onPointerMove}
      aria-label={label}
      // The lamp under the pill and the catch on its lower rim both read this.
      // They are one light, so it is declared once on the object rather than
      // twice on the halves — and the thumb keeps its own copy because it is a
      // different fact about the same state: where the lens is, not where the
      // light is.
      data-side={atEnd ? 'end' : 'start'}
      // Read by the thickness of the glass, not by the refraction: dispersion is
      // an optical property of a denser medium, so the `chroma` lens also gets
      // the deeper inner shadows that make an edge look like it has a body.
      data-lens={lens}
      // Also on the root, not only on the thumb: the silhouette layer is a
      // sibling of the thumb and cannot read an attribute set on it.
      data-moving={moving ? '' : undefined}
      className={['mkt-mode-pill', className ?? ''].join(' ')}
    >
      {/* Off-canvas by CSS, not by `display:none` — a hidden filter is not applied. */}
      <svg className="mkt-mode-pill-defs" aria-hidden="true" focusable="false">
        {/* THE FOUR REGION ATTRIBUTES BELOW ARE THE EFFECT, and their absence is why
            this lens has been inert since it was written. `backdrop-filter` in
            Chromium will not resolve an `feImage` unless the filter region and the
            image are both pinned to the element's own box: with the defaults
            (region −10% → 120%, image unsized) the map is never composited and the
            displacement silently does nothing — measured on a ruled ground at
            `scale="60"`, which moved not one pixel. The same filter applied through
            `filter:` rather than `backdrop-filter:` worked the whole time, which is
            what kept the fault invisible.

            The fix is reactbits' GlassSurface plumbing exactly: `x="0%" y="0%"
            width="100%" height="100%"` on both. Adapting that component turned out
            to mean adopting its wiring more than its look. */}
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
          {lens === 'chroma' ? (
            <>
              {(['r', 'g', 'b'] as const).map((ch, i) => (
                <Fragment key={ch}>
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="map"
                    scale={LENS_SCALE.chroma + (i - 1) * CHROMA_SPREAD}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result={`d${ch}`}
                  />
                  <feColorMatrix in={`d${ch}`} type="matrix" values={CHANNEL_MATRIX[ch]} result={ch} />
                </Fragment>
              ))}
              {/* `screen` and not `lighten`: the three passes carry one channel
                  each and zero in the other two, so screening is exactly addition
                  here — it reassembles the pixel rather than compositing three
                  pictures. */}
              <feBlend in="r" in2="g" mode="screen" result="rg" />
              <feBlend in="rg" in2="b" mode="screen" result="split" />
              {/* Half a pixel, and it is doing structural work rather than
                  softening: three displacement passes resample the backdrop three
                  times on three different grids, and where the bend is steep the
                  channels land on different pixel boundaries and stipple. This is
                  below the fringe's own width, so the colour survives and the
                  stair-stepping does not. */}
              <feGaussianBlur in="split" stdDeviation="0.5" />
            </>
          ) : (
            <feDisplacementMap
              in="SourceGraphic"
              in2="map"
              scale={LENS_SCALE.snell}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          )}
        </filter>
        {/* The label's own lens. `preserveAspectRatio="none"` stretches the 128×48
            bevel across whatever box it is given, so over a word it lands neutral
            in the middle and bending at the two ends — which is the whole reason
            the same map can serve a 72px thumb and a 40px word. Only the wash is
            run through it, never the glyphs themselves: displacing the text you
            are meant to read would be a legibility bug wearing an effect's name. */}
        <filter id={labelLensId} colorInterpolationFilters="sRGB">
          <feImage href={MODE_PILL_LENS} preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="3" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* The liquid silhouette's filter. Architecture from
            Jakubantalik/Libraries.dev `liquid-gooey` (MIT), and the architecture
            is the whole of what was taken: the goo runs on a silhouette layer
            and the real DOM rides crisp on top of it. That split is not a tidiness
            preference here, it is the only arrangement that works at all — an
            element with a `filter` becomes a backdrop root, so wrapping the pill
            in one would leave the thumb's `backdrop-filter` sampling an empty
            backdrop and the lens would simply stop refracting. The labels would
            fare no better: their glyphs are part of SourceGraphic, so every
            letter would grow a blob and start merging with the thumb.

            What is NOT taken is the merge itself. Two blobs bridge while the gap
            between them is on the order of the blur; this thumb crosses 154px in
            300ms on an ease-out curve that spends 75% of the distance in the
            first fifth of the time, so a neck would have to stretch past 100px
            within two frames. Real liquid breaks first, and so does this one —
            you get a detached droplet, not a bridge. The stretch below is the
            same idea done with one body instead of two, which is what this
            geometry can actually hold.

            The drop shadow is theirs though, and it matters: a shadow rebuilt on
            the merged silhouette is what stops the tail reading as a flat smear
            beside a thumb that has depth. */}
        <filter
          id={gooId}
          colorInterpolationFilters="sRGB"
          x="-25%"
          y="-25%"
          width="150%"
          height="150%"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
          {/* The classic 18 / -7 pairing: the intercept tracks the slope so the
              alpha crossing stays near 0.39. Binarising is inherent — whatever
              alpha goes in comes out opaque, which is why the layer's own
              translucency is set by the wrapper's opacity and not here. */}
          <feColorMatrix
            in="blur"
            type="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" result="body" />
          <feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="rgb(15 23 42)" floodOpacity="0.15" />
        </filter>
      </svg>

      {/* The light, in three parts, all of them behind the track and all of them
          travelling with the lens. The lamp is the source and everything that
          leaves the object; the groove layer is what the light does on its way
          out, inside the track's own walls; the reflection is the object saying
          it is standing on something. Real elements rather than pseudos because
          each needs its own travelling child, and the root has two pseudo slots
          for four jobs. */}
      <span aria-hidden="true" className="mkt-mode-pill-reflection" />
      <span aria-hidden="true" className="mkt-mode-pill-lamp" />
      <span aria-hidden="true" className="mkt-mode-pill-groove" />

      {/* The silhouette. One shape, behind the lens, carrying the deformation
          the lens is not allowed to have — that is the entire dividend of the
          split. It is invisible at rest, and deliberately so: it would otherwise
          sit in the thumb's backdrop and the lens would be refracting a white
          pad instead of the groove. */}
      <span aria-hidden="true" className="mkt-mode-pill-goo" style={{ filter: `url(#${gooId})` }}>
        <span className="mkt-mode-pill-goo-body" />
      </span>

      <span
        ref={thumbRef}
        aria-hidden="true"
        className="mkt-mode-pill-thumb"
        data-side={atEnd ? 'end' : 'start'}
        data-moving={moving ? '' : undefined}
        onTransitionEnd={onThumbTransitionEnd}
      >
        {/* The saturation rides here rather than on the thumb, and `index.css` has
            the reason: a `backdrop-filter` on the thumb makes it a backdrop root
            and leaves this layer sampling an empty buffer. Written as one
            declaration so the two compose. */}
        <span
          className="mkt-mode-pill-refract"
          style={{ backdropFilter: lens === 'chroma' ? `url(#${lensId}) saturate(1.3)` : `url(#${lensId})` }}
        />
        {/* The lamp seen through its own glass. Between the refraction and the
            bevel on purpose — the colour is INSIDE the lens, so the rim and the
            sheen have to sit on top of it or the glass stops containing it. */}
        <span className="mkt-mode-pill-core" />
        <span className="mkt-mode-pill-rim" />
        <span className="mkt-mode-pill-sheen" />
      </span>

      {options.map((option) => (
        <BaseToggle key={option.value} value={option.value} className="mkt-mode-pill-item">
          {option.icon}
          {/* The word twice. The first copy is the text — it carries the colour, the
              contrast measurement and everything a screen reader or a text search
              sees. The second is a wash clipped to the same glyphs and hidden from
              AT: it is where the face gradient, the grain and the refraction live,
              so none of that can touch the readable copy. Duplicating the string
              rather than using `content: attr()` is deliberate — Chrome and NVDA
              announce pseudo-element content, and this would say "Train Train". */}
          <span className="mkt-mode-pill-label">
            {option.label}
            <span
              aria-hidden="true"
              className="mkt-mode-pill-label-lens"
              style={{ filter: `url(#${labelLensId})` }}
            >
              {option.label}
            </span>
          </span>
        </BaseToggle>
      ))}
    </BaseToggleGroup>
  );
}
