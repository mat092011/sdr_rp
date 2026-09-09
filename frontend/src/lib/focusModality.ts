/**
 * Which device moved focus last, recorded on `<html>` so CSS can read it.
 *
 * `:focus-visible` is meant to mean "focus that deserves a ring", and browsers
 * are left to decide what that is. Chrome decides it with a heuristic that is
 * wrong in one specific, very reachable way: an element focused by a click does
 * not match, but it starts matching the moment ANY key goes down while it holds
 * focus — bare modifiers included. So you click a control, then touch Shift on
 * the way to a capital letter or a shortcut, and the control lights up as though
 * you had tabbed to it. It then stays lit. Firefox and Safari tie the ring to
 * how focus was ACQUIRED and show nothing at all here.
 *
 * This takes their side. Two capture-phase listeners, no state beyond one
 * attribute, and the rule that decides it all is: a key that cannot move focus
 * or type anything is not an interaction with this page.
 *
 * The attribute is ABSENT until the first input event, and absent means "show
 * the ring" — so a page that never receives input, a prerendered document before
 * hydration, or a build where this module failed to load all behave exactly as
 * they do today. The failure mode is a visible focus ring, which is the correct
 * direction for a thing to fail in.
 */

/** Keys that are held, not pressed. Nothing about them says "I am navigating". */
const HELD = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock']);

export function registerFocusModality(doc: Document = document): () => void {
  const root = doc.documentElement;

  const pointer = () => {
    root.dataset.focusSrc = 'pointer';
  };

  const key = (e: KeyboardEvent) => {
    if (HELD.has(e.key)) return;
    // Cmd+C, Ctrl+L, Alt+Tab: aimed at the browser or the OS, not at this page,
    // and none of them move focus inside it. Shift is deliberately not in this
    // test — Shift+Tab is the one modifier combination that does.
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    delete root.dataset.focusSrc;
  };

  // Capture, so both land before the event's own default action does. `keydown`
  // in particular has to clear the flag before Tab moves focus and the new
  // element is painted, or the ring arrives a frame late.
  doc.addEventListener('pointerdown', pointer, true);
  doc.addEventListener('keydown', key, true);

  return () => {
    doc.removeEventListener('pointerdown', pointer, true);
    doc.removeEventListener('keydown', key, true);
    delete root.dataset.focusSrc;
  };
}
