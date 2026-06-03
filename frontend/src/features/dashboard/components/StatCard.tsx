// ─── Stat Card ───────────────────────────────────────────────────────────────

export function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number | string;
  color: string;
}) {
  return (
    <div
      className="rounded-2xl p-5 flex flex-col gap-2"
      style={{
        background: 'rgb(var(--surface-card) / 0.6)',
        border: '1px solid rgb(var(--brand-rgb) / 0.15)',
        backdropFilter: 'blur(16px)',
      }}
    >
      <span className="text-xs font-medium uppercase tracking-wide" style={{ color: 'rgb(var(--text-muted))' }}>
        {label}
      </span>
      <span className="text-3xl font-bold" style={{ color }}>
        {value}
      </span>
    </div>
  );
}
