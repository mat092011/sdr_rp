/**
 * Buying signals found for one account, newest first.
 *
 * Rebuilt on the marketing token layer 2026-09-06; rebuilt against the real screen
 * 2026-09-07, and recoloured the same day. What was missing structurally was the
 * half that makes the feature what it is: `/research` takes a **target role** and
 * an **industry** and ranks signals by whether that person could act on them, not
 * by whether the event happened — the form's own hint says exactly that. A list of
 * company news with no one to aim it at is a news feed, which is the thing this is
 * arguing against.
 *
 * WHAT THE RECOLOURING FIXED. Strength was carried by one blue dot at two alphas,
 * on the argument that "three colours of dot were three things to look up". That
 * argument was right about the *old* card, which graded in `--accent-cyan-rgb` —
 * a colour with no meaning attached and, at the time, 1.68:1. It is wrong here,
 * because strong and weak are not two shades of one idea: the product already owns
 * a scale that says so, and a reader who knows green-amber-red from every other
 * screen in the app does not have to look anything up. What stays from that note
 * is the discipline behind it — the dot never carries the meaning alone, so each
 * row keeps its recency and the strong ones keep a word.
 */

import { StepLabel } from './StepLabel';

const SIGNALS = [
  { label: 'Series B — $42M raised', tone: 'ok', tag: 'Actionable', ago: '3d' },
  { label: 'Hiring 12 SDRs in EU', tone: 'ok', tag: 'Actionable', ago: '1w' },
  { label: 'Migrated to Snowflake', tone: 'warn', tag: null, ago: '2w' },
  { label: 'New VP Sales hired', tone: 'warn', tag: null, ago: '3w' },
] as const;

/** A filled-in form field, drawn. Two of them carry the ranking inputs. */
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="mkt-mock-head" style={{ marginBottom: '0.22rem' }}>{label}</div>
      <div
        style={{
          padding: '0.36rem 0.55rem',
          borderRadius: '0.55rem',
          border: '1px solid var(--color-mkt-border-control)',
          background: 'var(--color-mkt-canvas)',
          color: 'var(--color-mkt-ink)',
          fontWeight: 500,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {value}
      </div>
    </div>
  );
}

export function ResearchMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <StepLabel feature="research" />
        <span className="mkt-mock-meta">Stackline · 340 employees · B2B SaaS</span>
        <span className="mkt-mock-tag" data-tone="ok">High signal</span>
      </div>

      <div className="mkt-mock-body" style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '0.8rem' }}>
          <Field label="Target role" value="VP Sales" />
          <Field label="Industry" value="B2B SaaS" />
        </div>

        <div className="mkt-mock-head" style={{ marginBottom: '0.2rem' }}>Signals · ranked for this role</div>
        {SIGNALS.map((s) => (
          <div key={s.label} className="mkt-mock-row" data-score={s.tone} style={{ padding: '0.34rem 0' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
              <span
                aria-hidden="true"
                style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: 'currentColor' }}
              />
              <span style={{ color: 'var(--color-mkt-ink)' }}>{s.label}</span>
              {s.tag ? (
                <span className="mkt-mock-tag" data-tone="ok">{s.tag}</span>
              ) : null}
            </span>
            <span className="mkt-mock-meta">{s.ago}</span>
          </div>
        ))}

        {/* What the run is actually for. The signals are the evidence; this is the
            sentence a rep can open with, and it is what the Generate step below
            picks up. */}
        <div className="mkt-mock-stat" data-tone="info" style={{ marginTop: '0.8rem' }}>
          <div className="mkt-mock-head" style={{ marginBottom: '0.28rem', color: 'var(--color-info-on)' }}>
            Recommended angle
          </div>
          <p style={{ margin: 0, color: 'var(--color-mkt-ink)' }}>
            Twelve EU hires against a Series B means ramp time, not headcount, is the constraint —
            lead with time-to-first-meeting, not with coverage.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: '0.7rem', alignItems: 'center' }}>
          <span className="mkt-mock-tag" data-tone="brand">Write the email</span>
          <span className="mkt-mock-meta">6 sources cited</span>
        </div>
      </div>
    </div>
  );
}
