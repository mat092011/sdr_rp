/**
 * The prompt body, as both prompt viewers show it: monospaced, wrapped, and
 * capped at 12rem so nineteen of them still make a list you can scan.
 *
 * It is a component rather than a repeated class string because of `tabIndex`.
 * A box that scrolls and cannot take focus cannot be scrolled from the keyboard
 * at all, and prompts run past the cap routinely — so for anyone not using a
 * mouse, everything below the fold of every prompt was simply unreachable. That
 * pairing, the overflow and the focus, is the thing worth keeping in one place;
 * the two viewers had the same markup and would have lost it separately.
 *
 * `label` names which prompt you have landed in, since the box takes focus
 * before its own text is read.
 */
export function PromptTextBox({ label, text }: { label: string; text: string }) {
  return (
    <div
      tabIndex={0}
      aria-label={`Prompt text: ${label}`}
      className="bg-surface-input/60 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-secondary font-mono whitespace-pre-wrap max-h-48 overflow-y-auto"
    >
      {text}
    </div>
  );
}
