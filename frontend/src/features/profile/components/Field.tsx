export function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-content-muted">{label}</span>
      <span className="text-sm text-content-primary font-medium">{value || '—'}</span>
    </div>
  );
}
