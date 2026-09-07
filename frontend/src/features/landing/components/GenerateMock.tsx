/**
 * One generated touch, with the sequence it belongs to.
 *
 * Rebuilt on the marketing token layer 2026-09-06; rebuilt against the real
 * screen 2026-09-07. The chips along the top used to read SPIN / AIDA / PAS /
 * STAR, and only one of those is a style `/generate` offers: the list in
 * `generate.options` is Email Sequence, Direct Insight, Problem·Agitate·Solve and
 * the rest, so the card was advertising a picker the product does not have.
 *
 * It also showed a single email, which is the smaller half of what the feature
 * does — the default option is a five-touch sequence, and the thing worth showing
 * is that touch two already exists and knows what touch one said. Hence the
 * dashed row at the bottom: the same object, not yet opened.
 *
 * The body keeps the specifics it always had (a named company, a real figure, a
 * dated event) because the claim in the copy beside it is that the email is
 * written from evidence — and, since the card before it in the deck is the
 * research run those specifics came from, the two are the same story told twice.
 * A lorem-ipsum email would argue against both.
 *
 * The chips are drawn rather than real: this is a picture of the product, and a
 * `.mkt-btn` here would be the only button on the page that does nothing.
 */

const STYLES = ['Email sequence', 'Direct Insight', 'Problem · Agitate · Solve'];

export function GenerateMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        {STYLES.map((f, i) => (
          <span key={f} className="mkt-mock-chip" {...(i === 0 ? { 'data-on': '' } : {})}>
            {f}
          </span>
        ))}
      </div>

      <div className="mkt-mock-body" style={{ display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: '0.75rem',
            marginBottom: '0.7rem',
          }}
        >
          <span className="mkt-mock-label">Marcus Webb · VP Sales, Stackline</span>
          <span className="mkt-mock-meta">Touch 1 of 5</span>
        </div>

        <div style={{ color: 'var(--color-mkt-ink)' }}>
          <p style={{ marginBottom: '0.55rem' }}>
            <span className="mkt-mock-meta">Subject&nbsp;&nbsp;</span>
            12 EU hires, and the ramp behind them
          </p>
          <p style={{ marginBottom: '0.55rem' }}>Hi Marcus,</p>
          <p style={{ marginBottom: '0.55rem' }}>
            You&rsquo;re hiring twelve SDRs in the EU off the back of the Series B. The number that
            usually slips at that pace is not headcount, it&rsquo;s the weeks before a new rep is
            worth calling on.
          </p>
          <p style={{ marginBottom: '0.55rem' }}>
            Meridian AI put their intake through 40 rehearsal calls before week one and cut ramp from
            eleven weeks to six.
          </p>
          <p style={{ margin: 0 }}>Worth fifteen minutes?</p>
        </div>

        {/* Touch two, closed. The sequence is the product; one email is the
            preview of it. */}
        <div
          style={{
            marginTop: '0.9rem',
            padding: '0.55rem 0.75rem',
            borderRadius: '0.75rem',
            border: '1px dashed var(--color-mkt-hairline)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
          }}
        >
          <span className="mkt-mock-meta">Touch 2 · day 3</span>
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            &ldquo;One number on ramp, then I&rsquo;ll leave it&rdquo;
          </span>
        </div>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: '0.7rem',
            borderTop: '1px solid var(--color-mkt-hairline)',
            display: 'flex',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <span className="mkt-mock-chip" data-on="">Copy</span>
          <span className="mkt-mock-chip">Regenerate</span>
          <span className="mkt-mock-meta" style={{ marginLeft: 'auto' }}>Written from 4 signals</span>
        </div>
      </div>
    </div>
  );
}
