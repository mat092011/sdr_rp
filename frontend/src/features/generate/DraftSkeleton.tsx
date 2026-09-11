import { Spinner } from '../../components/ui';

/**
 * What the draft column shows while a generation runs.
 *
 * It was a spinner centred in an empty panel, which says "wait" and nothing else, for a request that
 * routinely takes ten to twenty seconds. This is the shape of what is coming — a subject line and a
 * body of paragraphs, in the column the draft will land in — so the wait is spent looking at where
 * the result will be rather than at a hole. It fakes no progress: the lines pulse, they do not fill.
 *
 * `role="status"` so the one real piece of information, that the email is being written, is
 * announced once rather than only drawn.
 */
const BODY_LINES = ['w-11/12', 'w-full', 'w-4/5', '', 'w-full', 'w-10/12', 'w-2/3', '', 'w-1/3'];

export function DraftSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="rounded-panel border border-brand-border bg-surface-card/60 p-5 backdrop-blur-card sm:p-6">
      <div className="mb-5 flex items-center gap-2.5 text-label text-content-muted">
        <Spinner size="sm" className="size-4" />
        {label}
      </div>
      <div aria-hidden="true" className="animate-pulse space-y-2.5">
        <div className="mb-5 h-4 w-1/2 rounded-pill bg-brand/15" />
        {BODY_LINES.map((width, i) =>
          width ? <div key={i} className={`h-2.5 rounded-pill bg-brand/10 ${width}`} /> : <div key={i} className="h-2" />,
        )}
      </div>
    </div>
  );
}
