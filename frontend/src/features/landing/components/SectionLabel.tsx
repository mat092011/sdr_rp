/**
 * The uppercase eyebrow above a section heading.
 *
 * The two gradient hairlines it used to be flanked by are gone with the dark page:
 * they were a `linear-gradient(to right, transparent, brand)` on each side, which
 * is a decoration that only reads on a dark ground and which this system's own
 * rule — separate by lightness and hairlines, never by glow — does not have a
 * place for. What is left is the word, in `pencil`, which is what a label is.
 */
export function SectionLabel({ children }: { children: string }) {
  return <div className="mkt-eyebrow">{children}</div>;
}
