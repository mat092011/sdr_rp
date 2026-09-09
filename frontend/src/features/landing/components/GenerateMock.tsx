/**
 * One generated touch, with the sequence it belongs to.
 *
 * Rebuilt on the marketing token layer 2026-09-06; rebuilt against the real screen
 * 2026-09-07. The chips along the top used to read SPIN / AIDA / PAS / STAR, and
 * only one of those is a style `/generate` offers: the list in `generate.options`
 * is Email Sequence, Direct Insight, Problem·Agitate·Solve and the rest, so the
 * card was advertising a picker the product does not have.
 *
 * It also showed a single email, which is the smaller half of what the feature
 * does — the default option is a five-touch sequence, and the thing worth showing
 * is that touch two already exists and knows what touch one said. Hence the dashed
 * row at the bottom: the same object, not yet opened.
 *
 * The body keeps the specifics it always had (a named company, a real figure, a
 * dated event) because the claim in the copy beside it is that the email is written
 * from evidence — and, since the card before it in the deck is the research run
 * those specifics came from, the two are the same story told twice. A lorem-ipsum
 * email would argue against both. The evidence is now marked in the body rather
 * than only asserted in the footer: the two phrases that came from a signal are
 * underlined in the tone the research card graded them, which is the whole of
 * "written from that account's own evidence" made visible in one glance.
 *
 * The chips are drawn rather than real: this is a picture of the product, and a
 * `.mkt-btn` here would be the only button on the page that does nothing.
 */

import { Fragment } from 'react';
import { StepLabel } from './StepLabel';

const STYLES = ['Email sequence', 'Direct Insight', 'Problem · Agitate · Solve'];

/** A phrase the model took from a named signal. */
function Cited({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        borderBottom: '2px solid var(--color-success-border)',
        background: 'var(--color-success-surface)',
        borderRadius: '0.2rem',
        padding: '0 0.12rem',
      }}
    >
      {children}
    </span>
  );
}

export function GenerateMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <StepLabel feature="generate" />
        {STYLES.map((f, i) => (
          <span key={f} className="mkt-mock-tag" {...(i === 0 ? { 'data-tone': 'brand' } : {})}>
            {f}
          </span>
        ))}
      </div>

      <div className="mkt-mock-body" style={{ display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: '0.75rem',
            marginBottom: '0.6rem',
          }}
        >
          <span className="mkt-mock-label">Marcus Webb · VP Sales, Stackline</span>
          <span className="mkt-mock-meta">Touch 1 of 5</span>
        </div>

        <div style={{ color: 'var(--color-mkt-ink)' }}>
          <p style={{ marginBottom: '0.5rem' }}>
            <span className="mkt-mock-head">Subject&nbsp;&nbsp;</span>
            12 EU hires, and the ramp behind them
          </p>
          <p style={{ marginBottom: '0.5rem' }}>Hi Marcus,</p>
          <p style={{ marginBottom: '0.5rem' }}>
            You&rsquo;re <Cited>hiring twelve SDRs in the EU</Cited> off the back of the{' '}
            <Cited>Series B</Cited>. The number that usually slips at that pace is not headcount,
            it&rsquo;s the weeks before a new rep is worth calling on.
          </p>
          <p style={{ margin: 0 }}>
            Meridian AI put their intake through 40 rehearsal calls before week one and cut ramp from
            eleven weeks to six. Worth fifteen minutes?
          </p>
        </div>

        {/* Touch two, closed. The sequence is the product; one email is the
            preview of it. */}
        <div
          style={{
            marginTop: '0.8rem',
            padding: '0.5rem 0.7rem',
            borderRadius: '0.7rem',
            border: '1px dashed var(--color-mkt-border-control)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
          }}
        >
          <span className="mkt-mock-head">Touch 2 · day 3</span>
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            &ldquo;One number on ramp, then I&rsquo;ll leave it&rdquo;
          </span>
        </div>

        {/* The sequence itself, which is the object the card is really about — one
            email is its preview. Five stops on a rail rather than five rows,
            because the interesting fact is the SPACING: the product decides when
            each touch lands, and a list would show the copy and hide the schedule. */}
        <div style={{ marginTop: '0.9rem' }}>
          <div className="mkt-mock-head" style={{ marginBottom: '0.4rem' }}>Sequence</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            {[
              { n: 1, when: 'today', on: true },
              { n: 2, when: 'day 3', on: false },
              { n: 3, when: 'day 7', on: false },
              { n: 4, when: 'day 12', on: false },
              { n: 5, when: 'day 20', on: false },
            ].map((t, i) => (
              <Fragment key={t.n}>
                {i > 0 ? (
                  <span
                    aria-hidden="true"
                    style={{ flex: 1, height: 1, background: 'var(--color-mkt-hairline)' }}
                  />
                ) : null}
                <span
                  className="mkt-mock-tag"
                  {...(t.on ? { 'data-tone': 'brand' } : {})}
                  style={{ gap: '0.28rem' }}
                >
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{t.n}</span>
                  <span style={{ opacity: t.on ? 0.85 : 1, fontWeight: 500 }}>{t.when}</span>
                </span>
              </Fragment>
            ))}
          </div>
        </div>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: '0.65rem',
            display: 'flex',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <span className="mkt-mock-tag" data-tone="brand">Copy</span>
          <span className="mkt-mock-tag">Regenerate</span>
          <span className="mkt-mock-tag" data-tone="ok">2 signals cited</span>
        </div>
      </div>
    </div>
  );
}
