import { createContext, useContext } from 'react';
import type { Mode } from '../components/layout/chrome';

export interface ModeContextValue {
  /** The half of the product the shell is currently dressed for. */
  mode: Mode;
  /** Switch modes and navigate to that mode's home. */
  setMode: (mode: Mode) => void;
}

export const ModeContext = createContext<ModeContextValue | null>(null);

export function useMode() {
  const ctx = useContext(ModeContext);
  if (!ctx) throw new Error('useMode must be used within ModeProvider');
  return ctx;
}
