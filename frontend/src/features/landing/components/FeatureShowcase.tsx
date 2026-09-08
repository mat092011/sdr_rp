import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MarketingModePill } from './MarketingModePill';
import { CallMock } from './CallMock';
import { ReportMock } from './ReportMock';
import { ResearchMock } from './ResearchMock';
import { GenerateMock } from './GenerateMock';

/**
 * The product walk: four steps, two modes, with autoplay and manual selection.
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
 * A swipe across the deck.
 *
 * Pointer events rather than touch events, and nothing is prevented: the page
 * still scrolls under the gesture, and a swipe only counts once it has travelled
 * 48px and is more horizontal than vertical by a clear margin. A mouse is
 * excluded on purpose — a drag with a mouse over a card is a text selection, and
 * turning it into a page change is the kind of help nobody asked for.
 */
function useDeckSwipe(onNext: () => void, onPrev: () => void) {
  const from = useRef<{ x: number; y: number } | null>(null);

  return {
    onPointerDown: (e: React.PointerEvent) => {
      from.current = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: React.PointerEvent) => {
      const start = from.current;
      from.current = null;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (dx < 0) onNext();
      else onPrev();
    },
    onPointerCancel: () => {
      from.current = null;
    },
  };
}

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


/**
 * The rail: four labelled segments, the current one filling.
 *
 * It was chosen out of five candidates on 2026-09-08 (chips, a labelled next
 * key, the cards themselves, and a pair of keys on the deck's edge were the
 * others; all four are deleted rather than left behind a flag). What it does
 * that the pair of glass arrows before it could not: say how many steps there
 * are and which one you are on, in the same object you use to move — the arrows
 * needed a counter beside them to answer half of that, and the counter was a
 * readout rather than a map.
 *
 * THE FILL IS THE CLOCK, and this is the whole of the autoplay. There is no
 * `setInterval` here and no `setTimeout`: the active segment's bar fills over
 * `--mkt-rail-dwell` and the deck advances on its `animationend`. Two reasons,
 * and the second is the one that matters:
 *
 *   - a timer and a progress bar are two clocks that have to agree, and they
 *     drift the moment the tab is backgrounded, the animation is throttled or a
 *     click resets one of them. Here the bar IS the timer, so the thing you are
 *     watching and the thing that fires are the same object.
 *   - CSS pauses the clock only while the section is off screen. Hover, focus
 *     and pinning leave it running. `prefers-reduced-motion` removes the fill
 *     animation and autoplay together.
 *
 * Each selection remounts the fill, including reselecting the current step.
 * Only the fill is replaced, so the button retains keyboard focus.
 */
function ShowcaseRail({
  step,
  cycle,
  goTo,
}: {
  step: number;
  cycle: number;
  goTo: (next: number) => void;
}) {
  const { t } = useTranslation('landing');
  const count = STEPS.length;

  return (
    <div
      className="mkt-showcase-nav"
      role="group"
      aria-label={t('features.nav.position', { n: step + 1, total: count })}
    >
      {STEPS.map((s, i) => (
        <button
          key={s.key}
          type="button"
          className="mkt-rail-step"
          aria-label={t('features.nav.goTo', { name: t(`features.steps.${s.key}.title`) })}
          {...(i === step ? { 'aria-current': 'step' as const, 'data-on': '' } : {})}
          onClick={() => goTo(i)}
        >
          <span className="mkt-rail-track" aria-hidden="true">
            <span
              key={i === step ? cycle : 'idle'}
              className="mkt-rail-fill"
              onAnimationEnd={(e) => {
                if (i === step && e.animationName === 'mkt-rail-fill') {
                  goTo((step + 1) % count);
                }
              }}
            />
          </span>
          <span className="mkt-nav-label">{t(`features.steps.${s.key}.short`)}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * A flag on the section that says "nothing here is on screen".
 *
 * It gates the clock — `landing.css` pauses the rail's fill while it is set, and
 * the fill IS the autoplay — so a deck four screens down does not quietly page
 * itself to a card nobody asked for, and does not spend a compositor on the
 * beam while it does.
 *
 * AN INTERSECTION OBSERVER CAME BACK, and the deletion note at the top of this
 * file is not being reversed. What was deleted was an observer DRIVING the deck:
 * the scroll position chose the card, which is why the wheel was doing two jobs
 * and why three compensating mechanisms grew around it. This one chooses
 * nothing. It answers one question — is any of this visible — and the answer
 * only ever stops a clock.
 */
function useOffScreen(ref: React.RefObject<HTMLElement | null>) {
  const [off, setOff] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const io = new IntersectionObserver(
      ([entry]) => setOff(!entry.isIntersecting),
      /* A screen of slack either way: the deck should already be running by the
         time it arrives, not start at the moment its first pixel lands. */
      { rootMargin: '100% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);

  return off;
}

/** Keep the four cards equally tall without clipping their natural content.
 * Observe untransformed content boxes so resizing and font loading update the
 * shared height without coupling measurement to the animated deck geometry. */
function useCardContentHeight(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cards = Array.from(el.querySelectorAll<HTMLElement>('.mkt-showcase-mock .mkt-mock'));
    const measure = () => {
      const height = Math.max(
        ...cards.map((card) => {
          const bar = card.querySelector<HTMLElement>('.mkt-mock-bar')!;
          const body = card.querySelector<HTMLElement>('.mkt-mock-body')!;
          return bar.offsetHeight + body.offsetHeight + card.offsetHeight - card.clientHeight;
        }),
      );
      el.style.setProperty('--mkt-showcase-content-h', `${height}px`);
    };
    const observer = new ResizeObserver(measure);
    for (const card of cards) {
      observer.observe(card.querySelector('.mkt-mock-bar')!);
      observer.observe(card.querySelector('.mkt-mock-body')!);
    }
    measure();
    return () => observer.disconnect();
  }, [ref]);
}

export function FeatureShowcase() {
  const { t } = useTranslation('landing');
  const [step, setStep] = useState(0);
  const [cycle, setCycle] = useState(0);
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
      setCycle((current) => current + 1);
      if (next === step) return;
      setFx(wraps(step, next, STEPS.length));
      setStep(next);
    },
    [step],
  );

  const mode: Mode = STEPS[step].mode;

  const swipe = useDeckSwipe(
    useCallback(() => goTo((step + 1) % STEPS.length), [goTo, step]),
    useCallback(() => goTo((step - 1 + STEPS.length) % STEPS.length), [goTo, step]),
  );

  const root = useRef<HTMLDivElement>(null);
  const off = useOffScreen(root);
  useCardContentHeight(root);

  return (
    <div className="mkt-showcase" ref={root} {...(off ? { 'data-hold': '' } : {})}>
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

        {/* The swipe lives on the stage rather than on the section: a drag that
            starts on the copy is a text selection, and one that starts on the
            deck is a gesture. */}
        <div className="mkt-showcase-stage" {...swipe}>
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
                {/* The beam's bloom, BEHIND the card and first in the DOM so it
                    paints there. It cannot be a pseudo-element on the card: the
                    card is `overflow: hidden` (four mocks depend on it) and the
                    whole point of this layer is the light that falls OUTSIDE the
                    card, on the night ground. Same transform, same angle, one
                    blur — `landing.css` carries the rest. */}
                <span className="mkt-card-beam" aria-hidden="true" />
                <s.Mock />
              </div>
            </article>
          ))}
        </div>

        {/* The carousel's control, and the section's clock — `ShowcaseRail`
            carries both, and the block header there says why they are one
            object rather than two that have to agree. */}
        <ShowcaseRail step={step} cycle={cycle} goTo={goTo} />
      </div>
    </div>
  );
}
