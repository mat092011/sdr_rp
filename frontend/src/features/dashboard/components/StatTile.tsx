import type { ReactNode } from 'react';

/**
 * One dashboard stat: small label above, large number below (`STITCH_BRIEF.md` D1).
 *
 * Label first is not decoration. Six tiles in a row are scanned by their numbers, and a number is
 * meaningless until you know what it counts — putting the label under it makes the eye go back up.
 * The reference (`overview reference.png`) does the same.
 *
 * A ruled column rather than a bordered box. The tiles sit inside the activity panel, and six boxes
 * inside a box read as six cards inside a card — the container doing the grouping that the numbers'
 * alignment already does. The hairline on the leading edge keeps each count its own column without
 * enclosing it. The label wraps instead of truncating: "Emails generated" came out as "Emails gener…"
 * at a 1024px window, and German is a third longer again.
 */
export function StatTile({ label, value, suffix }: { label: string; value: number; suffix?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col justify-between border-l border-brand-border pl-3">
      <p className="text-caption leading-snug text-content-muted">{label}</p>
      <p className="mt-1 text-heading font-semibold text-content-primary tabular-nums">
        {value.toLocaleString()}
        {suffix ? <span className="ml-0.5 text-label font-medium text-content-muted">{suffix}</span> : null}
      </p>
    </div>
  );
}
