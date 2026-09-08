/**
 * The coach report the call above produces.
 *
 * Rebuilt against the real screen 2026-09-07; recoloured the same day, and the
 * recolouring is the bigger change. Every bar on this card used to be
 * `--color-mkt-action`, including the one labelled "weakest" — so the card was
 * claiming a report that grades you and drawing one that does not. The product
 * decides those colours by score: `scoreColor()` in `lib/styles.ts` cuts at 7 and
 * 5 and hands back `--color-success-on` / `--color-warning-on` /
 * `--color-danger-on`, and `PillarBar` paints with exactly that. So do these.
 *
 * The pillar set is the cold-call one exactly — Hook, Permission to Talk,
 * Qualification, Value Teaser, Next Step — and the bar reads the way
 * `subtitleTurns` does, "{{type}} call — {{count}} turns".
 *
 * Qualification is 4.6 rather than the 5.1 it carried before, and the reason is
 * that 5.1 rounds to amber on the product's own thresholds while the copy calls it
 * the weakest. A card that names a failure and colours it "adequate" is the
 * scorecard this step exists to argue against.
 *
 * The grade badge is `GradeBadge`'s B exactly: `--color-info-*`, which is the one
 * tone in the set that is neither praise nor warning. Grades need five steps where
 * the states give four, which is why the app has a `grade-d` token at all.
 */

import { MockTitle } from './MockTitle';

const PILLARS = [
  { label: 'Hook', score: 8.4 },
  { label: 'Permission to Talk', score: 7.1 },
  { label: 'Qualification', score: 4.6 },
  { label: 'Value Teaser', score: 7.8 },
  { label: 'Next Step', score: 9.0 },
];

/** The product's own cut points, from `scoreColor()`. */
const tone = (score: number) => (score >= 7 ? 'ok' : score >= 5 ? 'warn' : 'bad');

export function ReportMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <MockTitle feature="report" />
        <span className="mkt-mock-meta">Coaching report · cold call, 23 turns</span>
      </div>

      <div className="mkt-mock-body">
        {/* The headline reading, and the only loud thing on the card. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', marginBottom: '0.6rem' }}>
          <span
            aria-hidden="true"
            style={{
              width: '2.3rem',
              height: '2.3rem',
              borderRadius: '0.75rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.05rem',
              fontWeight: 700,
              background: 'var(--color-info-surface)',
              color: 'var(--color-info-on)',
              border: '1px solid var(--color-info-border)',
              flexShrink: 0,
            }}
          >
            B
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
              <span className="mkt-mock-figure">7.6</span>
              <span className="mkt-mock-tag" data-tone="ok">▲ 1.2</span>
            </div>
            <div className="mkt-mock-meta" style={{ marginTop: '0.15rem' }}>overall · up from your last call</div>
          </div>
        </div>

        {/* Talk ratio. The one number a rep can act on without reading a word of
            the report, and the only one about the shape of the conversation
            rather than a moment inside it. Two-tone because the comparison IS the
            reading — a single filled bar makes 61% look like a score. */}
        <div style={{ marginBottom: '0.6rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'baseline', marginBottom: '0.3rem' }}>
            <span className="mkt-mock-head">Talk ratio</span>
            <span className="mkt-mock-meta">You 61% · Prospect 39%</span>
          </div>
          <span aria-hidden="true" style={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2 }}>
            <span style={{ width: '61%', background: 'var(--color-mkt-action)' }} />
            <span style={{ flex: 1, background: 'var(--color-mkt-border-control)' }} />
          </span>
        </div>

        <div className="mkt-mock-head" style={{ marginBottom: '0.25rem' }}>Performance by pillar</div>
        {PILLARS.map((p) => (
          <div
            key={p.label}
            className="mkt-mock-row"
            data-score={tone(p.score)}
            style={{ alignItems: 'center', padding: '0.15rem 0' }}
          >
            {/* Label and number adjacent, bar last — and the order is the shear's
                doing, not a preference. The deck leans each card by 6°, which drops
                a row's right end by `width · tan 6°` = 33px below its left end, and
                33px is two of these rows: with the number at the card's right edge,
                every pillar's score sat opposite the wrong pillar's name. Kept
                side by side they travel down the slope together, 14px apart, and
                the column of numbers still aligns for scanning. */}
            <span style={{ flex: '0 0 8.5rem', color: 'var(--color-mkt-ink)' }}>{p.label}</span>
            <span
              style={{
                flex: '0 0 2rem',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                fontWeight: 600,
                color: 'currentColor',
                textAlign: 'right',
              }}
            >
              {p.score.toFixed(1)}
            </span>
            {/* The bar is the comparison; the number is the fact. Both, because a
                bar alone cannot be read out and a number alone cannot be scanned. */}
            <span aria-hidden="true" className="mkt-mock-meter" style={{ flex: 1 }}>
              <span style={{ width: `${p.score * 10}%` }} />
            </span>
          </div>
        ))}

        <div className="mkt-mock-stat" data-tone="warn" style={{ marginTop: '0.55rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.3rem' }}>
            <span className="mkt-mock-head" style={{ color: 'var(--color-warning-on)' }}>
              Weakest — Qualification
            </span>
            <span className="mkt-mock-meta" style={{ fontFamily: 'var(--font-mono)' }}>02:14</span>
          </div>
          <p style={{ margin: 0, color: 'var(--color-mkt-ink)' }}>
            You met &ldquo;we&rsquo;re happy&rdquo; with a feature. Ask what happy is measured on.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: '0.5rem', alignItems: 'center' }}>
          <span className="mkt-mock-tag" data-tone="brand">Next drill · Qualification</span>
          <span className="mkt-mock-meta">Full transcript</span>
        </div>
      </div>
    </div>
  );
}
