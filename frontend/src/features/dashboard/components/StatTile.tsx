import type { ReactNode } from 'react';

/**
 * One dashboard stat: small label above, large number below (`STITCH_BRIEF.md` D1).
 *
 * Label first is not decoration. Six tiles in a row are scanned by their numbers, and a number is
 * meaningless until you know what it counts — putting the label under it makes the eye go back up.
 * The reference (`overview reference.png`) does the same.
 */
export function StatTile({ label, value, suffix }: { label: string; value: number; suffix?: ReactNode }) {
  return (
    <div className="rounded-card border border-brand-border bg-surface-page/40 px-3 py-2.5">
      <p className="truncate text-caption text-content-muted">{label}</p>
      <p className="mt-0.5 text-heading font-semibold text-content-primary tabular-nums">
        {value.toLocaleString()}
        {suffix ? <span className="text-label font-normal text-content-muted">{suffix}</span> : null}
      </p>
    </div>
  );
}
