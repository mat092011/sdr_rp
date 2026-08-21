import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ModeContext } from './ModeContext';
import { MODE_HOME, modeForPath, type Mode } from '../components/layout/chrome';

/** Shares the `nb.` prefix with `THEME_STORAGE_KEY`; both are user-visible shell state. */
export const MODE_STORAGE_KEY = 'nb.mode';

const DEFAULT_MODE: Mode = 'train';

function isMode(value: unknown): value is Mode {
  return value === 'train' || value === 'agent';
}

function readStoredMode(): Mode {
  // No storage during the marketing prerender. Those pages hide the chrome
  // entirely, so the default never reaches the markup.
  if (typeof window === 'undefined') return DEFAULT_MODE;
  const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
  return isMode(stored) ? stored : DEFAULT_MODE;
}

function persistMode(mode: Mode) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(MODE_STORAGE_KEY, mode);
}

/**
 * Owns which mode the shell is in (§2.3, decision 2).
 *
 * Two inputs, and their precedence is the whole rule: **the URL always wins**.
 * The mode is remembered between sessions, but opening `/campaigns/:id` in a
 * fresh tab must land in Agent whatever was stored — otherwise a shared link
 * arrives with the wrong sidebar. Mode-neutral routes report `null` and are
 * deliberately inert: they neither change the mode nor rewrite storage, so
 * passing through the dashboard on the way somewhere else cannot lose the half
 * of the product you were working in.
 */
export function ModeProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setModeState] = useState<Mode>(() => {
    // Seed from the URL on first render rather than after an effect, so the
    // toggle and the tree never paint the stored mode and then correct it.
    const fromPath = typeof window === 'undefined' ? null : modeForPath(window.location.pathname);
    return fromPath ?? readStoredMode();
  });

  const routeMode = modeForPath(location.pathname);

  useEffect(() => {
    if (!routeMode) return;
    if (routeMode !== mode) setModeState(routeMode);
    // Persisted even when the state already agrees. On a cold load the seed
    // above has *already* read the mode out of the URL, so `routeMode === mode`
    // on the very first render — and an effect that returns early there would
    // leave storage untouched. Opening a shared `/campaigns/:id` in a fresh tab
    // would then show Agent and remember Train, which is the one case a deep
    // link is supposed to settle. `persistMode` is an idempotent write.
    persistMode(routeMode);
  }, [routeMode, mode]);

  const setMode = useCallback(
    (next: Mode) => {
      persistMode(next);
      setModeState(next);
      // Switching has to move you. Leaving the URL alone would put an Agent
      // screen under Train chrome, which the effect above would then undo on
      // the very next render.
      navigate(MODE_HOME[next]);
    },
    [navigate],
  );

  return <ModeContext.Provider value={{ mode, setMode }}>{children}</ModeContext.Provider>;
}
