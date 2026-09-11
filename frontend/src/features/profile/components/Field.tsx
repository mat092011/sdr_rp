/**
 * A read-only label and value. Inside a `<dl>` it renders as a term and its description, which is
 * what it is; `as="div"` is for the one place it stands alone beside an Edit button.
 */
export function Field({ label, value, as = 'dl' }: { label: string; value: string; as?: 'dl' | 'div' }) {
  if (as === 'div') {
    return (
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-caption text-content-muted">{label}</span>
        <span className="truncate text-label font-medium text-content-primary">{value || '—'}</span>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-caption text-content-muted">{label}</dt>
      <dd className="wrap-break-word text-label font-medium text-content-primary">{value || '—'}</dd>
    </div>
  );
}
