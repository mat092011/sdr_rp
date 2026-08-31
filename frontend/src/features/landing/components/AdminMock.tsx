export function AdminMock() {
  const rows = [
    { name: 'Meridian AI', users: 18, emails: 4210, plan: 'Pro', status: 'active' },
    { name: 'Stackline', users: 7, emails: 1840, plan: 'Starter', status: 'active' },
    { name: 'Vaultex', users: 3, emails: 280, plan: 'Demo', status: 'trial' },
  ];
  return (
    <div style={{ borderRadius: 16, border: '1px solid rgb(var(--brand-rgb) / 0.2)', background: 'rgb(var(--surface-card) / 0.6)', backdropFilter: 'blur(12px)', overflow: 'hidden' }}>
      <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgb(var(--brand-rgb) / 0.1)' }}>
        <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.9rem', color: 'rgb(var(--text-primary))' }}>All Workspaces</div>
      </div>
      <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', minWidth: 420, borderCollapse: 'collapse', background: 'transparent' }}>
        <thead style={{ background: 'transparent' }}>
          <tr style={{ background: 'rgb(var(--brand-rgb) / 0.04)' }}>
            {['Tenant', 'Users', 'Emails', 'Plan', 'Status'].map(h => (
              <th key={h} style={{ padding: '0.5rem 0.75rem', textAlign: 'left', fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgb(var(--text-muted) / 0.6)', fontWeight: 500, letterSpacing: '0.06em', textTransform: 'uppercase', background: 'transparent' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody style={{ background: 'transparent' }}>
          {rows.map((r, i) => (
            <tr key={r.name} style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.07)', background: i % 2 === 0 ? 'transparent' : 'rgb(var(--brand-rgb) / 0.03)' }}>
              <td style={{ padding: '0.6rem 0.75rem', fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'rgb(var(--text-primary))', fontWeight: 600, background: 'transparent' }}>{r.name}</td>
              <td style={{ padding: '0.6rem 0.75rem', fontFamily: 'Share Tech Mono, monospace', fontSize: '0.78rem', color: 'rgb(var(--text-secondary))', background: 'transparent' }}>{r.users}</td>
              <td style={{ padding: '0.6rem 0.75rem', fontFamily: 'Share Tech Mono, monospace', fontSize: '0.78rem', color: 'rgb(var(--text-secondary))', background: 'transparent' }}>{r.emails.toLocaleString()}</td>
              <td style={{ padding: '0.6rem 0.75rem', background: 'transparent' }}>
                <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', padding: '0.15rem 0.5rem', borderRadius: 4, background: r.plan === 'Pro' ? 'rgb(var(--brand-600-rgb) / 0.2)' : r.plan === 'Demo' ? 'rgb(var(--warn-rgb) / 0.1)' : 'rgb(var(--brand-rgb) / 0.08)', color: r.plan === 'Pro' ? 'rgb(var(--text-muted))' : r.plan === 'Demo' ? 'rgb(var(--warn-text))' : 'rgb(var(--text-muted) / 0.7)' }}>{r.plan}</span>
              </td>
              <td style={{ padding: '0.6rem 0.75rem', background: 'transparent' }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: r.status === 'active' ? 'rgb(var(--ok-rgb))' : 'rgb(var(--warn-rgb))', display: 'inline-block', marginRight: 6 }} />
                <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgb(var(--text-muted) / 0.7)' }}>{r.status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
