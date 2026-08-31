export function ResearchMock() {
  const signals = [
    { label: 'Series B — $42M raised', strength: 'high', ago: '3d ago' },
    { label: 'Hiring 12 SDRs in EU', strength: 'high', ago: '1w ago' },
    { label: 'Migrated to Snowflake', strength: 'med', ago: '2w ago' },
    { label: 'New VP Sales hired', strength: 'med', ago: '3w ago' },
    { label: 'Tech stack: Salesforce, Outreach', strength: 'low', ago: '1mo ago' },
  ];
  const colors: Record<string, string> = { high: 'rgb(var(--accent-cyan-rgb))', med: 'rgb(var(--warn-text))', low: 'rgb(var(--text-muted))' };
  return (
    <div style={{ borderRadius: 16, border: '1px solid rgb(var(--brand-rgb) / 0.2)', background: 'rgb(var(--surface-card) / 0.6)', backdropFilter: 'blur(12px)', overflow: 'hidden' }}>
      <div style={{ padding: '0.875rem 1rem', borderBottom: '1px solid rgb(var(--brand-rgb) / 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.95rem', color: 'rgb(var(--text-primary))' }}>Stackline</div>
          <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: 'var(--brand)' }}>stackline.com · 340 employees · SaaS</div>
        </div>
        <div style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: '0.7rem', color: 'rgb(var(--accent-cyan-rgb))', background: 'rgb(var(--accent-cyan-rgb) / 0.08)', border: '1px solid rgb(var(--accent-cyan-rgb) / 0.2)', borderRadius: 6, padding: '0.2rem 0.5rem' }}>
          HIGH SIGNAL
        </div>
      </div>
      <div style={{ padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {signals.map(s => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid rgb(var(--brand-rgb) / 0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: colors[s.strength], flexShrink: 0, boxShadow: `0 0 6px ${colors[s.strength]}` }} />
              <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'rgb(var(--text-secondary))' }}>{s.label}</span>
            </div>
            <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgb(var(--text-muted) / 0.4)' }}>{s.ago}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
