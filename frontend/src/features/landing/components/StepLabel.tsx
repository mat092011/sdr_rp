/**
 * The name a card wears in the deck.
 *
 * WHY IT EXISTS. Stacked, a card shows one thing: the strip along its top. The
 * three behind the front one are that strip and nothing else, so whatever is
 * printed there is the entire label for a step — and the strip used to carry the
 * mock's own chrome ("Coaching report", "Stackline", a row of framework chips),
 * which names the picture rather than the product. The reference deck in the
 * brief puts a glyph and one word there, and one word is right: the reader is
 * being shown four features, and a stack that says `Train / Report / Research /
 * Generate` down its edge is a table of contents you can read at a glance.
 *
 * IT WAS `MockTitle` UNTIL 2026-09-09. The four mocks it titled are gone — the
 * cards hold rendered scenes now — and a component called `MockTitle` beside a
 * card with no mock in it is a name that has to be explained every time it is
 * read.
 *
 * THE GLYPHS ARE THE APP'S, path for path, from `components/layout/tree.tsx` and
 * the real `ModePill` — the sidebar rows a visitor meets after signing in. Drawing
 * a second set for the landing page would mean the page teaches an iconography the
 * product then contradicts. `Train` takes the mode pill's handset rather than the
 * sidebar's `newCall` plus, because the pill is on this same screen twelve rem
 * above the deck and the two have to agree.
 *
 * What the strip carried before is not deleted, it is demoted: it follows the name
 * as meta, which is the order the eye wants anyway — what this is, then which one.
 */
const paths: Record<string, string> = {
  /* The mode pill's handset — `PhoneIcon` in `FeatureShowcase.tsx`. */
  train:
    'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z',
  /* `ICONS.calls` — the sidebar row that opens `/reports`. */
  report:
    'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  /* `ICONS.research`. */
  research: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  /* `ICONS.generate`, which is also the pill's Agent glyph. */
  generate:
    'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
};

/**
 * English, like the scene under it: the card is a picture of a product whose
 * interface is English, not translatable page copy. The step's translated heading
 * and paragraph are in the column beside the deck.
 */
export function StepLabel({ feature }: { feature: keyof typeof paths | string }) {
  const label = feature.charAt(0).toUpperCase() + feature.slice(1);
  return (
    <span className="mkt-mock-name">
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={paths[feature]} />
      </svg>
      {label}
    </span>
  );
}
