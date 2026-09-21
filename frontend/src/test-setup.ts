import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { loadAppNamespaces, loadLanguage, SUPPORTED_LANGUAGES } from './i18n';

/**
 * Every dictionary, up front.
 *
 * In the app only English is bundled and the rest are fetched per language, which
 * is what keeps three unused locales out of the entry chunk. Tests are the one
 * place that wants the old all-at-once shape: a test that renders in German
 * should assert on German text, not on whether a chunk happened to arrive, and a
 * dynamic import still in flight when the suite tears down surfaces as an
 * unhandled rejection rather than as a failing assertion. Awaiting here is
 * allowed — Vitest runs setup files as modules.
 */
await Promise.all(
  SUPPORTED_LANGUAGES.flatMap((lng) => [loadLanguage(lng), loadAppNamespaces(lng)]),
);

afterEach(() => {
  cleanup();
});

/**
 * jsdom implements no layout, so it ships no `ResizeObserver` either. The skinned
 * `ToggleGroup` uses one to keep its thumb on the pressed item when the group
 * reflows — a locale swap, a late font, a wrap to a second line. A no-op stub is
 * the honest shape here: there is nothing to observe in a tree with no boxes, and
 * guarding the component instead would put a branch in production code for a
 * capability every supported browser has had since 2020.
 */
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

/* `AnimationEvent` is stubbed in `test-globals.ts`, which runs BEFORE this file:
   React reads the prefixed animation-event names at import time, and this file
   imports `@testing-library/react` — so react-dom is already initialised by the
   time any statement here runs. The reasoning is in that file. */

/**
 * jsdom ships no media pipeline, so `HTMLMediaElement.play()` is one of the
 * methods it defines as "not implemented": it logs an error and returns
 * `undefined`. The spec says `play()` returns a Promise, and `FeatureShowcase`
 * takes it at its word — `void v.play().catch(() => {})`, because an autoplay
 * that a browser declines is not an error worth surfacing but an unhandled
 * rejection is.
 *
 * Stubbed here rather than guarded in the component, for the reason the
 * `ResizeObserver` stub above gives: the alternative is a branch in production
 * code for an environment no visitor is using. `pause()` is stubbed with it so a
 * paused card does not log either.
 */
HTMLMediaElement.prototype.play = function play() {
  return Promise.resolve();
};
HTMLMediaElement.prototype.pause = function pause() {};

/**
 * jsdom implements no CSS engine, so it ships no `matchMedia` either. The deck
 * asks one question through it — whether the card is the phone's width, which
 * decides which cut of each scene it loads — and `usePrefersReducedMotion`-style
 * checks elsewhere ask another.
 *
 * The stub answers "no match", which is the wide layout and the motion-allowed
 * branch: the behaviour a test that does not say otherwise should get. A test
 * that needs the other answer can replace `window.matchMedia` for its own scope.
 */
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;
