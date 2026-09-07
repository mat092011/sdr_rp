/**
 * The coach report the call above produces.
 *
 * Rebuilt against the real screen 2026-09-07. Two things it was inventing:
 * pillar names ("Discovery", "Value framing") that no call type in
 * `report.pillars` uses, and a header that said nothing about which call this
 * was. The five below are the cold-call set exactly — Hook, Permission to Talk,
 * Qualification, Value Teaser, Next Step — and the bar reads the way
 * `subtitleTurns` does, "{{type}} call — {{count}} turns".
 *
 * The showcase step it belongs to claims two things — that the feedback is clear
 * and that it is immediately actionable — so the mock has to show both. Scores
 * alone are the first without the second, which is the failure mode the copy is
 * arguing against ("'good call' is not coaching"). Hence a score, the pillars it
 * decomposes into, and one instruction naming the moment it applies to.
 *
 * The weakest pillar is called out rather than left to be spotted: a report you
 * have to read twice to find the problem in is a scorecard.
 */

const PILLARS = [
  { label: 'Hook', score: 8.4 },
  { label: 'Permission to Talk', score: 7.1 },
  { label: 'Qualification', score: 5.1, weakest: true },
  { label: 'Value Teaser', score: 7.8 },
  { label: 'Next Step', score: 9.0 },
];

export function ReportMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <span className="mkt-mock-label" style={{ fontSize: '0.8rem' }}>Coaching report</span>
        <span className="mkt-mock-meta" style={{ marginLeft: 'auto' }}>Cold call — 23 turns</span>
      </div>

      <div className="mkt-mock-body">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: '0.15rem' }}>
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

        {/* Talk ratio. It is the one number a rep can act on without reading a
            word of the report, and the only one that is about the shape of the
            conversation rather than a moment inside it. */}
        <div style={{ margin: '0.7rem 0 0.8rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span className="mkt-mock-meta">You 61%</span>
            <span className="mkt-mock-meta">Prospect 39%</span>
          </div>
          <span
            aria-hidden="true"
            style={{
              display: 'flex',
              marginTop: '0.3rem',
              height: 6,
              borderRadius: 3,
              overflow: 'hidden',
              background: 'var(--color-mkt-card)',
            }}
          >
            <span style={{ width: '61%', background: 'var(--color-mkt-action)' }} />
          </span>
        </div>

        <div className="mkt-mock-meta" style={{ marginBottom: '0.2rem', letterSpacing: '0.08em' }}>
          PERFORMANCE BY PILLAR
        </div>
        {PILLARS.map((p) => (
          <div key={p.label} className="mkt-mock-row" style={{ alignItems: 'center', padding: '0.27rem 0' }}>
            <span style={{ flex: '0 0 9rem', color: 'var(--color-mkt-ink)' }}>{p.label}</span>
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
            marginTop: '0.6rem',
            padding: '0.6rem 0.8rem',
            borderRadius: '0.75rem',
            background: 'var(--color-mkt-card)',
          }}
        >
          <div className="mkt-mock-meta" style={{ marginBottom: '0.3rem' }}>TOP IMPROVEMENT</div>
          <p style={{ margin: 0 }}>
            At 02:14 you met &ldquo;we&rsquo;re happy&rdquo; with a feature. Ask what happy is measured
            on — you did exactly that at 03:40.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: '0.55rem', alignItems: 'center' }}>
          <span className="mkt-mock-chip" data-on="">Next drill · Qualification</span>
          <span className="mkt-mock-meta" style={{ marginLeft: 'auto' }}>Full transcript</span>
        </div>
      </div>
    </div>
  );
}
