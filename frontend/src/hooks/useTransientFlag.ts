import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Boolean flag that auto-resets to false after `timeout` ms. Replaces the
 * repeated `setSaved(true); setTimeout(() => setSaved(false), N)` pattern
 * (saved-flash in prompt editors, copy buttons, etc.).
 */
export function useTransientFlag(timeout = 2000): [boolean, () => void] {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const trigger = useCallback(() => {
    setOn(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), timeout);
  }, [timeout]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return [on, trigger];
}
