export function SectionLabel({ children }: { children: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem' }}>
      <span style={{ display: 'block', height: 1, width: 28, background: 'linear-gradient(to right, transparent, #0033e6)' }} />
      <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: '#0033e6', letterSpacing: '0.15em', textTransform: 'uppercase' }}>
        {children}
      </span>
      <span style={{ display: 'block', height: 1, width: 28, background: 'linear-gradient(to left, transparent, #0033e6)' }} />
    </div>
  );
}
