/**
 * One generated email, with the framework it was written to.
 *
 * Rebuilt on the marketing token layer 2026-09-06, out of the dark page's
 * translucent glass. The two buttons are drawn rather than real — this is a
 * picture of the product, and a `.mkt-btn` here would be the only button on the
 * page that does nothing when clicked.
 *
 * The body keeps the specifics it always had (a named company, a real figure, a
 * dated event) because the claim in the copy beside it is that the email is
 * written from evidence. A lorem-ipsum email would argue the opposite.
 */

const FRAMEWORKS = ['SPIN', 'AIDA', 'PAS', 'STAR'];

export function GenerateMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        {FRAMEWORKS.map((f, i) => (
          <span key={f} className="mkt-mock-chip" {...(i === 0 ? { 'data-on': '' } : {})}>
            {f}
          </span>
        ))}
      </div>

      <div className="mkt-mock-body">
        <div className="mkt-mock-meta" style={{ marginBottom: '0.5rem' }}>GENERATED EMAIL</div>
        <div style={{ color: 'var(--color-mkt-ink)' }}>
          <p style={{ marginBottom: '0.55rem' }}>Hi Marcus,</p>
          <p style={{ marginBottom: '0.55rem' }}>
            Noticed Stackline just expanded into EU markets — congrats on the Series B. With a new
            region often comes a 3–4× increase in outbound volume needs.
          </p>
          <p style={{ marginBottom: '0.55rem' }}>
            We help sales teams like yours hit that volume with the reps they already have. Meridian
            AI went from 200 to 2,000 personalized emails/week in their first month.
          </p>
          <p style={{ margin: 0 }}>Worth a 15-minute conversation?</p>
        </div>

        <div
          style={{
            marginTop: '1rem',
            paddingTop: '0.75rem',
            borderTop: '1px solid var(--color-mkt-hairline)',
            display: 'flex',
            gap: 8,
          }}
        >
          <span className="mkt-mock-chip" data-on="">Copy</span>
          <span className="mkt-mock-chip">Regenerate</span>
        </div>
      </div>
    </div>
  );
}
