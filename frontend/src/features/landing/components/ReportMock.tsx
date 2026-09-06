/**
 * The coach report the call above produces.
 *
 * The showcase step it belongs to claims two things — that the feedback is clear
 * and that it is immediately actionable — so the mock has to show both. Scores
 * alone are the first without the second, which is the failure mode the copy is
 * arguing against ("'good call' is not coaching"). Hence a grade, the pillars it
 * decomposes into, and one instruction naming the moment it applies to.
 *
 * The weakest pillar is called out rather than left to be spotted: a report you
 * have to read twice to find the problem in is a scorecard.
 */

const PILLARS = [
  { label: 'Discovery', score: 8.4 },
  { label: 'Objection handling', score: 5.1, weakest: true },
  { label: 'Value framing', score: 7.8 },
  { label: 'Next step', score: 9.0 },
];

export function ReportMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <span className="mkt-mock-label" style={{ fontSize: '0.8rem' }}>Call report</span>
        <span className="mkt-mock-meta">Sarah Chen · 4:31 · just now</span>
      </div>

      <div className="mkt-mock-body">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: '0.9rem' }}>
          <span
            style={{
              fontSize: '2.4rem',
              fontWeight: 700,
              letterSpacing: '-0.03em',
              lineHeight: 1,
              color: 'var(--color-mkt-ink)',
            }}
          >
            7.6
          </span>
          <span className="mkt-mock-meta">overall · up 1.2 from your last call</span>
        </div>

        {PILLARS.map((p) => (
          <div key={p.label} className="mkt-mock-row" style={{ alignItems: 'center' }}>
            <span style={{ flex: '0 0 8.5rem', color: 'var(--color-mkt-ink)' }}>{p.label}</span>
            {/* The bar is the comparison; the number is the fact. Both, because a
                bar alone cannot be read out and a number alone cannot be scanned. */}
            <span
              aria-hidden="true"
              style={{
                flex: 1,
                height: 6,
                borderRadius: 3,
                background: 'var(--color-mkt-card)',
                overflow: 'hidden',
              }}
            >
              <span
                style={{
                  display: 'block',
                  width: `${p.score * 10}%`,
                  height: '100%',
                  borderRadius: 3,
                  background: p.weakest ? 'var(--color-mkt-faint)' : 'var(--color-mkt-action)',
                }}
              />
            </span>
            <span
              className="mkt-mock-meta"
              style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-mkt-ink)' }}
            >
              {p.score.toFixed(1)}
            </span>
          </div>
        ))}

        <div
          style={{
            marginTop: '0.9rem',
            padding: '0.7rem 0.85rem',
            borderRadius: '0.75rem',
            background: 'var(--color-mkt-card)',
          }}
        >
          <div className="mkt-mock-meta" style={{ marginBottom: '0.3rem' }}>DO THIS NEXT</div>
          <p style={{ margin: 0 }}>
            At 02:14 you answered the &ldquo;we&rsquo;re happy&rdquo; objection with a feature. Ask what
            &ldquo;happy&rdquo; is measured on first — you did this well at 03:40.
          </p>
        </div>
      </div>
    </div>
  );
}
