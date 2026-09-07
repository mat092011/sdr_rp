import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MarketingModePill } from './MarketingModePill';
import { CallMock } from './CallMock';
import { ReportMock } from './ReportMock';
import { ResearchMock } from './ResearchMock';
import { GenerateMock } from './GenerateMock';

/**
 * The product walk: four steps, two modes, driven by scroll position.
 *
 * WHAT THIS REPLACED, and why the shape changed rather than the styling. It was a
 * rail of three cards beside a sticky panel, advancing itself every 8 seconds
 * until you touched it. Three problems, all of them structural: a control that
 * moves on its own does not read as a control; three tools was the org chart of
 * the product rather than the order a visitor meets it in; and the copy described
 * capabilities without ever naming what they were for.
 *
 * Each step now states a problem before it states an answer, and the four are
 * grouped 2 + 2 under the same Train ⇄ Agent split the app itself uses.
 *
 * THE MOCKS ARE A DECK, not four panels taking turns fading (2026-09-07). Same
 * object as reactbits' CardSwap and none of its code: the section already knows
 * which step it is on, so a card's depth is `(index - step) mod 4` and every
 * offset in `landing.css` is a multiple of that one number. No GSAP, no timeline,
 * nothing to keep in sync with the scroll — which is also the roadmap's standing
 * rule for this page, since the landing's critical path is its biggest problem.
 * The copy still cross-fades; the mocks turn.
 *
 * HOW THE STEP IS DRIVEN. Four sentinels, one IntersectionObserver, and a
 * `rootMargin` of `-50% 0px -50%` that collapses the viewport to a line across its
 * middle. Exactly one sentinel crosses that line at a time, so "which step" is
 * whatever last reported `isIntersecting` — no scroll listener, no `scrollY`
 * arithmetic, and nothing that reads layout during a scroll.
 *
 * THE SECTION IS OBSERVED TOO, and that is not redundancy. A hard flick can carry
 * the page past a sentinel between two frames, and the failure it produces is
 * specific: the last card never reaches the front, because the scroll that would
 * have shown it is the same one that left the section. The section's own entry
 * carries `boundingClientRect` and `rootBounds`, so which side it went out on is
 * free to read — past the bottom pins the deck to the last step, past the top to
 * the first. Whatever a fast scroll skips, it cannot skip the end.
 *
 * THE PILL SWITCHES ITSELF, and that costs no new API: `MarketingModePill` is
 * fully controlled, so the mode is just `step < 2`. Clicking it runs the same
 * relationship backwards and scrolls to that mode's first step.
 *
 * ONE DOM FOR BOTH LAYOUTS. Below 900px, and whenever reduced motion is asked
 * for, the pinning and the deck are both switched off in CSS and the four panels
 * stack in normal flow. That is a stylesheet decision on purpose — branching in
 * JS would render a stacked page on the server and a pinned one after hydration,
 * which is a mismatch, and pinning a section to the viewport on a phone is where
 * these sequences usually break anyway. The observer keeps running there and
 * simply drives an attribute nothing is reading.
 */

/**
 * The two glyphs are the app's, path for path — the same pair `PrimitivesPage`
 * draws in the real `ModePill`. The pill on this page is a picture of a control
 * the visitor meets again after signing in, so it has to be the same picture: an
 * icon that only exists in marketing is a promise the product does not keep.
 *
 * Agent was a radiating spark until 2026-09-06, and the spark was wrong twice
 * over. It disagreed with the app, which draws an envelope, and it disagreed with
 * the mode: Agent researches an account and writes the email, so the envelope is
 * what the work produces. A generic sparkle means "AI happens here", which is the
 * one thing every product in this category already claims.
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

/** The first step of each mode, which is where the pill scrolls to. */
const MODE_ENTRY: Record<Mode, number> = { train: 0, agent: 2 };

/** How long a programmatic scroll is given to arrive before its claim is dropped. */
const SCROLL_CLAIM_MS = 1200;

export function FeatureShowcase() {
  const { t } = useTranslation('landing');
  const [step, setStep] = useState(0);
  /** The card thrown by the last advance, until its animation ends. */
  const [leaving, setLeaving] = useState<number | null>(null);
  const sentinels = useRef<(HTMLDivElement | null)[]>([]);
  const sectionRef = useRef<HTMLDivElement | null>(null);
  /**
   * The step a click on the pill is scrolling towards.
   *
   * Without it the pill was the one control on this page that did not answer the
   * pointer: it is driven by `step`, `step` is driven by the observer, and the
   * observer does not report until the smooth scroll lands — so the thumb sat
   * still for most of a second and then moved, which reads as the click having
   * missed and something else having happened afterwards. The click sets the step
   * itself now, and this holds the observer off until the scroll arrives, because
   * a jump from Train to Agent crosses step 1 on the way and that intermediate
   * report would drag the thumb back before the page had stopped.
   */
  const claimRef = useRef<number | null>(null);
  const claimTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const releaseClaim = useCallback(() => {
    claimRef.current = null;
    if (claimTimer.current !== null) {
      clearTimeout(claimTimer.current);
      claimTimer.current = null;
    }
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === sectionRef.current) {
            // Overshoot. The section has left the middle line entirely, so the
            // deck is pinned to whichever end it went out on.
            if (entry.isIntersecting || claimRef.current !== null) continue;
            const box = entry.boundingClientRect;
            const root = entry.rootBounds;
            if (!root) continue;
            if (box.bottom <= root.top) setStep(STEPS.length - 1);
            else if (box.top >= root.bottom) setStep(0);
            continue;
          }
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.step);
          if (Number.isNaN(index)) continue;
          // A programmatic scroll owns the step until it gets where it is going.
          if (claimRef.current !== null) {
            if (index === claimRef.current) releaseClaim();
            continue;
          }
          setStep(index);
        }
      },
      // A line across the middle of the viewport. Any smaller region and a fast
      // scroll can jump the gap between two sentinels without either reporting.
      { rootMargin: '-50% 0px -50% 0px', threshold: 0 },
    );
    for (const el of sentinels.current) if (el) observer.observe(el);
    if (sectionRef.current) observer.observe(sectionRef.current);

    // Any real scroll input hands the step back immediately: a claim that outlived
    // its scroll would otherwise ignore the visitor for the rest of its second.
    const drop = () => releaseClaim();
    window.addEventListener('wheel', drop, { passive: true });
    window.addEventListener('touchstart', drop, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('wheel', drop);
      window.removeEventListener('touchstart', drop);
      releaseClaim();
    };
  }, [releaseClaim]);

  // Which card to throw. Only the ordinary one-step advance gets the animation:
  // going back, or crossing two steps at once from the pill, is the deck
  // re-placing itself rather than one card leaving the top of it.
  const previous = useRef(step);
  useEffect(() => {
    const from = previous.current;
    previous.current = step;
    if (from === step) return;
    setLeaving((from + 1) % STEPS.length === step ? from : null);
  }, [step]);

  const mode: Mode = STEPS[step].mode;

  const onModeChange = useCallback(
    (next: Mode) => {
      const target = MODE_ENTRY[next];
      claimRef.current = target;
      if (claimTimer.current !== null) clearTimeout(claimTimer.current);
      claimTimer.current = setTimeout(releaseClaim, SCROLL_CLAIM_MS);
      setStep(target);
      // `block: 'center'` puts the sentinel on the same line the observer watches,
      // so the step the pill selects is the step that ends up reported.
      sentinels.current[target]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    [releaseClaim],
  );

  return (
    <div className="mkt-showcase" ref={sectionRef}>
      {/* Absolutely positioned so they add no height of their own: the section's
          height is what buys the scroll, and these only divide it. */}
      <div className="mkt-showcase-sentinels" aria-hidden="true">
        {STEPS.map((s, i) => (
          <div
            key={s.key}
            data-step={i}
            ref={(el) => {
              sentinels.current[i] = el;
            }}
          />
        ))}
      </div>

      <div className="mkt-showcase-sticky">
        <div className="mkt-showcase-pill">
          <MarketingModePill<Mode>
            value={mode}
            onChange={onModeChange}
            label={t('features.pillLabel')}
            options={[
              { value: 'train', label: t('features.modes.train'), icon: PhoneIcon },
              { value: 'agent', label: t('features.modes.agent'), icon: MailIcon },
            ]}
          />
        </div>

        <div className="mkt-showcase-stage">
          {STEPS.map((s, i) => (
            <article
              key={s.key}
              className="mkt-showcase-panel"
              // Depth in the deck: 0 is the card in front. Every offset and the
              // stacking order are multiples of it — see `landing.css`.
              style={{ '--cs-d': (i - step + STEPS.length) % STEPS.length } as React.CSSProperties}
              {...(i === step ? { 'data-active': '' } : {})}
              {...(i === leaving ? { 'data-leaving': '' } : {})}
              onAnimationEnd={() => setLeaving((current) => (current === i ? null : current))}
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

        {/* Where you are inside the current mode. Two steps per mode, so two
            marks — a four-dot row would contradict the pill it sits under. */}
        <div className="mkt-showcase-progress" aria-hidden="true">
          {STEPS.filter((s) => s.mode === mode).map((s, i) => (
            <span key={s.key} {...(step - MODE_ENTRY[mode] === i ? { 'data-on': '' } : {})} />
          ))}
        </div>
      </div>
    </div>
  );
}
