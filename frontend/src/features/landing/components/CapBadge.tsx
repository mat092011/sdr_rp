export function CapBadge({ children }: { children: string }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '0.3rem 0.75rem', borderRadius: 999,
      background: 'rgb(var(--brand-600-rgb) / 0.1)', border: '1px solid rgb(var(--brand-600-rgb) / 0.2)',
      fontFamily: 'var(--font-display)', fontSize: '0.8rem', color: 'rgb(var(--text-muted))',
    }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'rgb(var(--accent-cyan-rgb))', flexShrink: 0 }} />
      {children}
    </span>
  );
}
