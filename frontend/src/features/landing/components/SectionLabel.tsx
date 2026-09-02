export function SectionLabel({ children }: { children: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem' }}>
      <span style={{ display: 'block', height: 1, width: 28, background: 'linear-gradient(to right, transparent, rgb(var(--brand-600-rgb)))' }} />
      <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.72rem', color: 'rgb(var(--brand-600-rgb))', letterSpacing: '0.15em', textTransform: 'uppercase' }}>
        {children}
      </span>
      <span style={{ display: 'block', height: 1, width: 28, background: 'linear-gradient(to left, transparent, rgb(var(--brand-600-rgb)))' }} />
    </div>
  );
}
