import { useLayoutEffect, type ReactNode } from 'react';
import { AbsoluteFill } from 'remotion';
import { I18nextProvider } from 'react-i18next';

import i18n from './i18n';
import { FROZEN_NOW } from './timing';
import './styles.css';

/**
 * The wall clock, pinned for the length of the render.
 *
 * Done once at module scope rather than in a hook, because it has to be in place
 * before the first component reads it — `CallTimer` inside `PhoneFrame` samples
 * `Date.now()` in a `useState` initialiser, which runs during the very first
 * render of the tree. A render that reads real time is a render that comes out
 * differently on every run: the frame that was approved and the frame that ships
 * would not be the same picture. Everything that wants an elapsed time gets it
 * from props derived from the frame number instead.
 */
Date.now = () => FROZEN_NOW;

/**
 * The card's face, and nothing else.
 *
 * WHY LIGHT. The app ships both themes and the deck could have taken either; the
 * cards are light because the section they stand in is not. `--color-mkt-night`
 * is 0.6% luminance, and a card at 90% is the whole reason the pile reads as four
 * lit objects standing on a ground rather than four rectangles pasted onto it —
 * the spill-shadow and the border beam are both built on that contrast. A dark
 * scene on a dark section would need all three rebuilt to say the same thing.
 *
 * THE THEME GOES ON `:root` AND NOWHERE ELSE, and the first render is the proof.
 * `index.css` offers `[data-surface='marketing']` as a subtree opt-in, which is
 * what this component used at first — and the scene came out with the DARK
 * theme's text on the light card, invisible. The reason is the one CSS gotcha
 * that never announces itself: Tailwind's `@theme` declares
 * `--color-content-primary: rgb(var(--text-primary))` on `:root`, and a custom
 * property's value is substituted where it is DECLARED, not where it is used. So
 * `--color-content-primary` is computed once, against the root's `--text-primary`,
 * and descendants inherit that finished colour. Redefining `--text-primary` lower
 * down changes nothing that went through `@theme` — which is every Tailwind
 * `text-*` / `bg-*` utility the app's components are built from.
 *
 * The subtree selector still works for rules that read the raw token directly,
 * which is why the marketing page can use it. Component screens cannot.
 */
export function Stage({
  children,
  theme = 'light',
}: {
  children: ReactNode;
  theme?: 'light' | 'dark';
}) {
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <I18nextProvider i18n={i18n}>
      <AbsoluteFill
        style={{
          /* `--color-mkt-canvas` is not a colour chosen here: it is the token
             `.mkt-mock` paints its own face with, so the rendered scene and the
             HTML strip above it are one surface with a hairline between them. */
          background: theme === 'light' ? 'var(--color-mkt-canvas)' : 'rgb(var(--surface-page))',
          /* THE GRADIENT IS RETIRED, and this is the one place the scene is
             allowed to be ahead of the app.

             `--brand-gradient` still fills the primary button on the screens the
             redesign has not reached — `SignalCard`, `SequencePreview`, the train
             and auth screens all set it by hand — so a faithful render shows it,
             and the first cut of these demos did. The design system has already
             moved: `.mkt-btn-primary` in `index.css` is a FLAT `--color-mkt-action`
             with an inset highlight, and the note beside it retires the old
             gradient CTA by name ("elevation by another name on a system that has
             none"). A landing page advertising a button its own buttons no longer
             look like is the drift this pipeline exists to prevent, pointed the
             wrong way.

             One token, redefined for the subtree, so every call site follows —
             including the rep's chat bubble, which reads the same variable. When
             those screens migrate, this line is deleted and nothing else changes. */
          ['--brand-gradient' as string]: 'var(--color-mkt-action)',
          fontFamily: 'var(--font-sans)',
          color: 'rgb(var(--text-primary))',
          /* The scene is composed for this box and cropped by it, never scrolled
             inside it: `TranscriptPanel` calls `scrollIntoView` on every change,
             which in a headless render would move the frame under the camera. */
          overflow: 'hidden',
        }}
      >
        {children}
      </AbsoluteFill>
    </I18nextProvider>
  );
}
