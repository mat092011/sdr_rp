import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import './i18n';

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
