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
 * HOW THE STEP IS DRIVEN. Four sentinels, one IntersectionObserver, and a
 * `rootMargin` of `-50% 0px -50%` that collapses the viewport to a line across its
 * middle. Exactly one sentinel crosses that line at a time, so "which step" is
 * whatever last reported `isIntersecting` — no scroll listener, no `scrollY`
 * arithmetic, and nothing that reads layout during a scroll.
 *
 * THE PILL SWITCHES ITSELF, and that costs no new API: `MarketingModePill` is
 * fully controlled, so the mode is just `step < 2`. Clicking it runs the same
 * relationship backwards and scrolls to that mode's first step.
 *
 * ONE DOM FOR BOTH LAYOUTS. Below 900px, and whenever reduced motion is asked
 * for, the pinning is switched off in CSS and the four panels stack in normal
 * flow. That is a stylesheet decision on purpose — branching in JS would render a
 * stacked page on the server and a pinned one after hydration, which is a
 * mismatch, and pinning a section to the viewport on a phone is where these
 * sequences usually break anyway. The observer keeps running there and simply
 * drives an attribute nothing is reading.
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

export function FeatureShowcase() {
  const { t } = useTranslation('landing');
  const [step, setStep] = useState(0);
  const sentinels = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.step);
          if (!Number.isNaN(index)) setStep(index);
        }
      },
      // A line across the middle of the viewport. Any smaller region and a fast
      // scroll can jump the gap between two sentinels without either reporting.
      { rootMargin: '-50% 0px -50% 0px', threshold: 0 },
    );
    for (const el of sentinels.current) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const mode: Mode = STEPS[step].mode;

  const onModeChange = useCallback((next: Mode) => {
    // `block: 'center'` puts the sentinel on the same line the observer watches,
    // so the step the pill selects is the step that ends up reported.
    sentinels.current[MODE_ENTRY[next]]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  return (
    <div className="mkt-showcase">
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
              {...(i === step ? { 'data-active': '' } : {})}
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
