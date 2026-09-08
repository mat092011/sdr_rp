import { useCallback, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MarketingModePill } from './MarketingModePill';
import { MODE_PILL_LENS } from '../../../components/ui/modePillLens';
import { CallMock } from './CallMock';
import { ReportMock } from './ReportMock';
import { ResearchMock } from './ResearchMock';
import { GenerateMock } from './GenerateMock';

/**
 * The product walk: four steps, two modes, advanced by hand.
 *
 * ## Scroll no longer drives it (2026-09-07)
 *
 * The version this replaces bought four viewports of scroll, cut them with
 * sentinels and turned the deck from an `IntersectionObserver`. It worked, and it
 * was still wrong in a way that only shows up in use: the visitor's scroll was
 * doing two jobs at once — moving down the page and operating a control — and
 * neither had a stopping point. You could not look at a card without the next
 * scroll taking it away, and you could not leave the section without playing the
 * whole sequence. Everything downstream of that was compensation: a claim on the
 * pill's click so a smooth scroll would not overwrite it, a second observer on the
 * section so a hard flick could not skip the last card, an animation flag with its
 * own lifecycle. Three mechanisms, all of them there to keep a control that answers
 * the wheel from answering it wrongly.
 *
 * The deck is a carousel now, and a carousel has buttons. Two of them, plus the
 * pill, and each one does exactly what it says on release. What went with the
 * observer: the sentinels, the claim, the overshoot guard, the `wheel`/`touchstart`
 * listeners and the section ref. About a hundred lines, none of them replaced.
 *
 * ## The section still pins, and that is not a leftover
 *
 * Pinning was never the mechanism — it was the reason the mechanism was needed. A
 * deck you operate by hand has to hold still while you operate it, and a section
 * that scrolls away under the button you are about to press is worse than one that
 * never pinned at all. So the sticky stays and the scroll it consumes drops from
 * four viewports to `--mkt-showcase-dwell`: enough that the section visibly takes
 * hold, not so much that leaving it feels like an escape.
 *
 * ## The deck is CardSwap's geometry, without CardSwap
 *
 * `makeSlot` in reactbits' component is `x: i·d`, `y: −i·v`, `z: −i·d·1.5`, plus a
 * constant `skewY` and a descending z-index — a stack seen from one corner. That
 * is the arrangement, and it is what the screenshot in the brief is showing. What
 * is not taken is how it gets there: GSAP, a timeline per swap, a `setInterval`,
 * and a mutable order array. Here the depth is `(index − step) mod 4`, written to
 * `--cs-d` on the panel, and every offset in `landing.css` is a multiple of it, so
 * a step change is four transitions the compositor runs on its own.
 *
 * REAL PERSPECTIVE THIS TIME, and the earlier objection is answered rather than
 * forgotten. A first attempt at this deck used `perspective` on the panel and the
 * cards drifted, because `perspective-origin` defaults to the centre of the
 * perspective element and the cards sat in its right-hand column — every card
 * projected toward a vanishing point that was not on the deck. The fix is the one
 * CardSwap itself uses: the perspective belongs to a box the deck is CENTRED in,
 * so it goes on `.mkt-showcase-mock`, which is that box. Four panels means four
 * identical such boxes, geometrically coincident, so the projection is the same
 * for all of them.
 *
 * ## One DOM for both layouts
 *
 * Below 900px, and whenever reduced motion is asked for, the pinning and the deck
 * are both switched off in CSS and the four panels stack in normal flow. A branch
 * in JS would render a stacked page on the server and a pinned one after
 * hydration. All four panels stay in the accessibility tree in both layouts, which
 * is why the arrows are `aria-hidden`-free but the copy is not gated on them: a
 * screen reader reads the four steps in order and never needs the carousel.
 */

/**
 * The two glyphs are the app's, path for path — the same pair `PrimitivesPage`
 * draws in the real `ModePill`. The pill on this page is a picture of a control
 * the visitor meets again after signing in, so it has to be the same picture.
 */
const PhoneIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
  </svg>
);
const MailIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const ChevronLeft = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
const ChevronRight = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 5l7 7-7 7" />
  </svg>
);

type Mode = 'train' | 'agent';

const STEPS = [
  { key: 'call', mode: 'train', Mock: CallMock },
  { key: 'report', mode: 'train', Mock: ReportMock },
  { key: 'research', mode: 'agent', Mock: ResearchMock },
  { key: 'generate', mode: 'agent', Mock: GenerateMock },
] as const;

/** The first step of each mode, which is where the pill lands. */
const MODE_ENTRY: Record<Mode, number> = { train: 0, agent: 2 };

/**
 * Which cards wrap on a step change, and which way.
 *
 * A step change moves every card, but almost all of them move WITHIN the stack —
 * depth 2 to depth 1 has nothing in its way and the CSS transition is the whole of
 * it. What needs animating is the one or two cards that cross the entire pile.
 *
 * With `k` the signed number of steps travelled, a card at depth `d` lands at
 * `d − k`, and it wraps exactly when that falls outside `0…3`. Advancing (`k > 0`)
 * that is `d < k` — the front card on a one-step advance, the front two on the
 * pill's jump. Retreating (`k < 0`) it is `d ≥ 4 + k`, the back card coming
 * forward. The signed `k` is the point: `next − step` alone cannot tell the back
 * arrow (0 → 3, a retreat of one) from three advances, and the version this
 * replaces animated neither.
 */
function wraps(step: number, next: number, count: number) {
  /* Signed and shortest: a raw difference of 3 on a four-card deck is a retreat
     of one, and −3 is an advance of one. */
  let k = next - step;
  if (k > count / 2) k -= count;
  if (k < -count / 2) k += count;

  const from = new Map<number, number>();
  for (let i = 0; i < count; i += 1) {
    const d = (i - step + count) % count;
    if (k > 0 ? d < k : d >= count + k) from.set(i, d);
  }
  return { kind: k > 0 ? ('throw' as const) : ('catch' as const), from };
}

export function FeatureShowcase() {
  const { t } = useTranslation('landing');
  const [step, setStep] = useState(0);
  /** The cards crossing the pile on the last change, until their animation ends. */
  const [fx, setFx] = useState<ReturnType<typeof wraps> | null>(null);

  /**
   * Both `set`s are plain calls rather than one updater deciding the other. A
   * `setFx` nested inside a `setStep` callback is a side effect in a state
   * updater, which React runs twice under StrictMode — and the second run would
   * compare the already-advanced step against itself and clear the animation.
   */
  const goTo = useCallback(
    (next: number) => {
      if (next === step) return;
      setFx(wraps(step, next, STEPS.length));
      setStep(next);
    },
    [step],
  );

  const mode: Mode = STEPS[step].mode;

  const lensId = useId().replace(/:/g, '-');
  const navLens = `${lensId}-nav`;

  return (
    <div className="mkt-showcase">
      <div className="mkt-showcase-sticky">
        {/* Absolutely positioned over the stage rather than stacked above it.
            As a block it reserved the top of the sticky, and the stage's top edge
            became a horizontal line the receding cards were sliced by — a crop
            with nothing on screen to explain it. Floating it frees the whole
            height for the deck AND gives the lens something to bend: the back
            cards now travel underneath the glass. */}
        <div className="mkt-showcase-pill">
          <MarketingModePill<Mode>
            lens="chroma"
            value={mode}
            onChange={(next) => goTo(MODE_ENTRY[next])}
            label={t('features.pillLabel')}
            options={[
              { value: 'train', label: t('features.modes.train'), icon: PhoneIcon },
              { value: 'agent', label: t('features.modes.agent'), icon: MailIcon },
            ]}
          />
        </div>

        <div className="mkt-showcase-stage">
          {/* The arrows' lens. One filter for both, because they are the same
              size and the same material; off-canvas by CSS rather than
              `display: none`, since a hidden filter is not applied. */}
          <svg className="mkt-mode-pill-defs" aria-hidden="true" focusable="false">
            {/* Same region pinning as the pill's, and for the same reason:
                `backdrop-filter` in Chromium will not resolve an unsized `feImage`
                against a default filter region, and the displacement silently does
                nothing. See `MarketingModePill.tsx`. */}
            <filter id={navLens} colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
              <feImage
                href={MODE_PILL_LENS}
                x="0"
                y="0"
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                result="map"
              />
              <feDisplacementMap in="SourceGraphic" in2="map" scale="9" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </svg>

          {STEPS.map((s, i) => (
            <article
              key={s.key}
              className="mkt-showcase-panel"
              // Depth in the deck: 0 is the card in front. Every offset and the
              // stacking order are multiples of it — see `landing.css`. `--cs-d0`
              // is where a wrapping card is coming FROM, which the keyframes need
              // because the pill wraps two cards from two different depths.
              style={
                {
                  '--cs-d': (i - step + STEPS.length) % STEPS.length,
                  ...(fx?.from.has(i) ? { '--cs-d0': fx.from.get(i) } : null),
                } as React.CSSProperties
              }
              {...(i === step ? { 'data-active': '' } : {})}
              {...(fx?.from.has(i) ? { [`data-${fx.kind}`]: '' } : null)}
              // Cleared on the first `animationend` from a wrapping panel: the
              // throw and the catch are one duration with no delay, so the cards
              // in `fx` finish on the same frame. The guard keeps the copy's own
              // fly-in — which also bubbles here — from clearing the deck early.
              onAnimationEnd={(e) => {
                if (e.target === e.currentTarget) setFx(null);
              }}
            >
              <div className="mkt-showcase-copy">
                <p className="mkt-showcase-mode">{t(`features.modes.${s.mode}`)}</p>
                <p className="mkt-showcase-problem">{t(`features.steps.${s.key}.problem`)}</p>
                <h3 className="mkt-showcase-title">{t(`features.steps.${s.key}.title`)}</h3>
                <p className="mkt-showcase-solution">{t(`features.steps.${s.key}.solution`)}</p>
              </div>
              <div className="mkt-showcase-mock">
                <s.Mock />
              </div>
            </article>
          ))}
        </div>

        {/* The carousel's controls, under the copy rather than over the deck: a
            button that covers the evidence it is there to page through is a
            button in the wrong place. The counter between them is the position
            indicator — four steps now have one readout instead of the two-dot
            row that used to contradict the pill above it. */}
        <div className="mkt-showcase-nav">
          <button
            type="button"
            className="mkt-glass-btn"
            aria-label={t('features.prev')}
            onClick={() => goTo((step - 1 + STEPS.length) % STEPS.length)}
          >
            <span className="mkt-glass-btn-refract" style={{ backdropFilter: `url(#${navLens}) saturate(1.25)` }} />
            <span className="mkt-glass-btn-rim" />
            <span className="mkt-glass-btn-sheen" />
            <span className="mkt-glass-btn-glyph">{ChevronLeft}</span>
          </button>

          <p className="mkt-showcase-count" aria-hidden="true">
            <span data-now="">{String(step + 1).padStart(2, '0')}</span>
            <span data-rule="" />
            {String(STEPS.length).padStart(2, '0')}
          </p>

          <button
            type="button"
            className="mkt-glass-btn"
            aria-label={t('features.next')}
            onClick={() => goTo((step + 1) % STEPS.length)}
          >
            <span className="mkt-glass-btn-refract" style={{ backdropFilter: `url(#${navLens}) saturate(1.25)` }} />
            <span className="mkt-glass-btn-rim" />
            <span className="mkt-glass-btn-sheen" />
            <span className="mkt-glass-btn-glyph">{ChevronRight}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
