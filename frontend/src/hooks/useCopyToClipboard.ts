import { useCallback } from 'react';
import { useTransientFlag } from './useTransientFlag';

/**
 * Copy text to the clipboard with a transient "copied" flag. Replaces the
 * duplicated clipboard logic in EmailDraftPreview + SequencePreview.
 */
export function useCopyToClipboard(timeout = 2000): [boolean, (text: string) => Promise<void>] {
  const [copied, flash] = useTransientFlag(timeout);

  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        flash();
      } catch {
        // clipboard unavailable (insecure context / denied) — silently ignore
      }
    },
    [flash],
  );

  return [copied, copy];
}
