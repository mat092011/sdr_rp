/**
 * The workspace admin's user table.
 *
 * It was a super-admin tenant table until 2026-09-06 — "All workspaces", one row
 * per company, a Plan column — which is a screen no customer will ever open. That
 * view belongs to whoever operates the platform, and putting it on a page selling
 * the product advertised an ability to look at other companies' workspaces to the
 * very buyer whose isolation the section below promises. What a customer's admin
 * actually gets is this: their own company, nobody else's.
 *
 * The columns are the real ones — `admin.tenantAdmin.users.columns` is Name,
 * Email, Role, Status, Last seen, and the header line is that page's seat counter.
 * A product mock earns its place by being a photograph of the product; inventing
 * columns here would make it a drawing of one.
 *
 * Rebuilt on the shared `.mkt-mock` chrome. The version before that set
 * `background: transparent` on the table, every `<thead>`, every `<tr>` and every
 * `<td>` — nine declarations existing only to stop the app's dark table styles
 * bleeding through. On the marketing surface there are no table styles to fight.
 */

const ROWS = [
  { name: 'Sarah Chen', email: 's.chen@meridian.io', role: 'Owner', seen: '2 min ago', active: true },
  { name: 'Tom Okafor', email: 't.okafor@meridian.io', role: 'Admin', seen: '1 h ago', active: true },
  { name: 'Lena Fischer', email: 'l.fischer@meridian.io', role: 'User', seen: '3 d ago', active: false },
];

const HEAD = ['Name', 'Email', 'Role', 'Status', 'Last seen'];

const cell: React.CSSProperties = { padding: '0.6rem 0.75rem', textAlign: 'left' };

export function AdminMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <span className="mkt-mock-label" style={{ fontSize: '0.85rem' }}>Your team</span>
        <span className="mkt-mock-meta">12 of 20 seats used</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: '26rem', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              {HEAD.map((h) => (
                <th
                  key={h}
                  style={{
                    ...cell,
                    fontSize: '0.7rem',
                    fontWeight: 500,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: 'var(--color-mkt-pencil)',
                    borderBottom: '1px solid var(--color-mkt-hairline)',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.email} style={{ borderTop: '1px solid var(--color-mkt-hairline)' }}>
                <td style={{ ...cell, fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-mkt-ink)' }}>
                  {r.name}
                </td>
                <td style={{ ...cell, fontSize: '0.78rem', color: 'var(--color-mkt-pencil)' }}>
                  {r.email}
                </td>
                <td style={cell}>
                  <span className="mkt-mock-chip" {...(r.role === 'Owner' ? { 'data-on': '' } : {})}>
                    {r.role}
                  </span>
                </td>
                <td style={{ ...cell, fontSize: '0.75rem', color: 'var(--color-mkt-pencil)' }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      display: 'inline-block',
                      marginRight: 6,
                      background: r.active ? 'rgb(var(--ok-rgb))' : 'rgb(var(--warn-rgb))',
                    }}
                  />
                  {r.active ? 'active' : 'inactive'}
                </td>
                <td style={{ ...cell, fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--color-mkt-pencil)' }}>
                  {r.seen}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
