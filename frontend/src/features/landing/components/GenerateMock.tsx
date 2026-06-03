export function GenerateMock() {
  return (
    <div style={{ borderRadius: 16, border: '1px solid rgb(var(--brand-rgb) / 0.2)', background: 'rgb(var(--surface-card) / 0.6)', backdropFilter: 'blur(12px)', overflow: 'hidden', fontSize: '0.8rem' }}>
      <div style={{ borderBottom: '1px solid rgb(var(--brand-rgb) / 0.1)', padding: '0.75rem 1rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        {['SPIN', 'AIDA', 'PAS', 'STAR'].map((f, i) => (
          <span key={f} style={{ padding: '0.2rem 0.6rem', borderRadius: 6, background: i === 0 ? 'rgb(var(--brand-600-rgb) / 0.3)' : 'rgb(var(--brand-rgb) / 0.07)', color: i === 0 ? 'rgb(var(--text-muted))' : 'rgb(var(--text-muted) / 0.4)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem' }}>
            {f}
          </span>
        ))}
      </div>
      <div style={{ padding: '1rem' }}>
        <div style={{ fontFamily: 'Outfit, sans-serif', color: 'rgb(var(--text-muted) / 0.4)', fontSize: '0.7rem', marginBottom: '0.5rem' }}>GENERATED EMAIL</div>
        <div style={{ fontFamily: 'Outfit, sans-serif', color: 'rgb(var(--text-secondary))', lineHeight: 1.65, fontSize: '0.82rem' }}>
          <p style={{ marginBottom: '0.5rem' }}>Hi Marcus,</p>
          <p style={{ marginBottom: '0.5rem' }}>Noticed Stackline just expanded into EU markets — congrats on the Series B. With a new region often comes an 3–4× increase in outbound volume needs.</p>
          <p style={{ marginBottom: '0.5rem' }}>We help sales teams like yours scale that volume without scaling headcount. Meridian AI went from 200 to 2,000 personalized emails/week in their first month.</p>
          <p>Worth a 15-minute conversation?</p>
        </div>
        <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid rgb(var(--brand-rgb) / 0.1)', display: 'flex', gap: 8 }}>
          <button style={{ padding: '0.35rem 0.75rem', borderRadius: 7, background: 'linear-gradient(135deg, rgb(var(--brand-600-rgb)), #0066ff)', color: 'white', border: 'none', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>Copy</button>
          <button style={{ padding: '0.35rem 0.75rem', borderRadius: 7, background: 'rgb(var(--brand-rgb) / 0.08)', color: 'rgb(var(--text-muted))', border: '1px solid rgb(var(--brand-rgb) / 0.15)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', cursor: 'pointer' }}>Regenerate</button>
        </div>
      </div>
    </div>
  );
}
