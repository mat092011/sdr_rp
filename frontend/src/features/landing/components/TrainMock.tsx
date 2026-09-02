export function TrainMock() {
  const messages = [
    { role: 'ai', text: "Thanks for reaching out. We're actually pretty happy with our current solution — what makes you think we'd need to switch?" },
    { role: 'user', text: "Totally fair. I'm not here to push a switch — just to understand if there's a gap. What's your current outbound volume per rep per week?" },
    { role: 'ai', text: "Maybe 80–100 emails. Takes up most of their morning." },
    { role: 'user', text: "That makes sense. What if that morning dropped to 20 minutes and volume tripled — what would your team do with the time back?" },
  ];
  return (
    <div style={{ borderRadius: 16, border: '1px solid rgb(var(--brand-rgb) / 0.2)', background: 'rgb(var(--surface-card) / 0.6)', backdropFilter: 'blur(12px)', overflow: 'hidden' }}>
      <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgb(var(--brand-rgb) / 0.1)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'rgb(var(--accent-cyan-rgb))', boxShadow: '0 0 8px rgb(var(--accent-cyan-rgb))', animation: 'pulse 2s infinite' }} />
        <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.8rem', color: 'rgb(var(--text-muted))' }}>Live call simulation — AI Buyer: Sarah, VP Ops</span>
      </div>
      <div style={{ padding: '0.875rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: 220, overflowY: 'auto' }}>
        {messages.map((m, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{
              maxWidth: '80%', padding: '0.5rem 0.75rem', borderRadius: 10,
              background: m.role === 'user' ? 'rgb(var(--brand-600-rgb) / 0.25)' : 'rgb(var(--brand-rgb) / 0.08)',
              border: m.role === 'user' ? '1px solid rgb(var(--brand-600-rgb) / 0.3)' : '1px solid rgb(var(--brand-rgb) / 0.12)',
              fontFamily: 'var(--font-display)', fontSize: '0.78rem', color: 'rgb(var(--text-secondary))', lineHeight: 1.5,
            }}>
              {m.text}
            </div>
          </div>
        ))}
      </div>
      <div style={{ padding: '0.5rem 1rem 0.75rem', display: 'flex', gap: 6 }}>
        <div style={{ flex: 1, padding: '0.4rem 0.75rem', borderRadius: 8, background: 'rgb(var(--brand-rgb) / 0.06)', border: '1px solid rgb(var(--brand-rgb) / 0.15)', fontFamily: 'var(--font-display)', fontSize: '0.75rem', color: 'rgb(var(--text-muted) / 0.4)' }}>
          Your response...
        </div>
        <button style={{ padding: '0.4rem 0.7rem', borderRadius: 8, background: 'var(--brand-gradient)', border: 'none', cursor: 'pointer' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
        </button>
      </div>
    </div>
  );
}
