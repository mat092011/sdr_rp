/**
 * Buying signals found for one account, newest first.
 *
 * Rebuilt on the marketing token layer 2026-09-06; rebuilt against the real
 * screen 2026-09-07. What was missing was the half that makes the feature what it
 * is: `/research` takes a **target role** and an **industry** and ranks signals by
 * whether that person could act on them, not by whether the event happened — the
 * form's own hint says exactly that. A list of company news with no one to aim it
 * at is a news feed, which is the thing this is arguing against. So the inputs are
 * on the card, and so is the recommended angle the run produces.
 *
 * Strength is carried by ink weight rather than by hue. Three colours of dot were
 * three things to look up; a signal that matters is simply darker. The card the
 * old version was is also why: it graded signals in `--accent-cyan-rgb`, which
 * measures 1.68:1 on this surface.
 */

const SIGNALS = [
  { label: 'Series B — $42M raised', strength: 'high', ago: '3d ago' },
  { label: 'Hiring 12 SDRs in EU', strength: 'high', ago: '1w ago' },
  { label: 'Migrated to Snowflake', strength: 'med', ago: '2w ago' },
  { label: 'New VP Sales hired', strength: 'med', ago: '3w ago' },
] as const;

const DOT: Record<string, { background: string; opacity: number }> = {
  high: { background: 'var(--color-mkt-action)', opacity: 1 },
  med: { background: 'var(--color-mkt-action)', opacity: 0.45 },
  low: { background: 'var(--color-mkt-faint)', opacity: 0.5 },
};

/** A filled-in form field, drawn. Two of them carry the ranking inputs. */
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="mkt-mock-meta" style={{ marginBottom: '0.25rem' }}>{label}</div>
      <div
        style={{
          padding: '0.4rem 0.6rem',
          borderRadius: '0.6rem',
          border: '1px solid var(--color-mkt-hairline)',
          background: 'var(--color-mkt-card)',
          color: 'var(--color-mkt-ink)',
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
      <div className="mkt-mock-bar" style={{ alignItems: 'flex-start' }}>
        <div>
          <div className="mkt-mock-label" style={{ fontSize: '0.85rem' }}>Stackline</div>
          <div className="mkt-mock-meta">stackline.com · 340 employees · B2B SaaS</div>
        </div>
        <span className="mkt-mock-chip" data-on="" style={{ marginLeft: 'auto' }}>
          HIGH SIGNAL
        </span>
      </div>

      <div className="mkt-mock-body" style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <Field label="TARGET ROLE" value="VP Sales" />
          <Field label="INDUSTRY" value="B2B SaaS" />
        </div>

        {SIGNALS.map((s) => (
          <div key={s.label} className="mkt-mock-row" style={{ padding: '0.38rem 0' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
              <span
                aria-hidden="true"
                style={{ width: 6, height: 6, borderRadius: '50%', flexShrink: 0, ...DOT[s.strength] }}
              />
              <span style={{ color: 'var(--color-mkt-ink)' }}>{s.label}</span>
            </span>
            <span className="mkt-mock-meta">{s.ago}</span>
          </div>
        ))}

        {/* What the run is actually for. The signals are the evidence; this is the
            sentence a rep can open with, and it is what the Generate step below
            picks up. */}
        <div
          style={{
            marginTop: '0.85rem',
            padding: '0.7rem 0.85rem',
            borderRadius: '0.75rem',
            background: 'var(--color-mkt-card)',
          }}
        >
          <div className="mkt-mock-meta" style={{ marginBottom: '0.3rem' }}>RECOMMENDED ANGLE</div>
          <p style={{ margin: 0 }}>
            Twelve EU hires against a Series B means ramp time, not headcount, is the constraint —
            lead with time-to-first-meeting, not with coverage.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: '0.75rem', alignItems: 'center' }}>
          <span className="mkt-mock-chip" data-on="">Write the email</span>
          <span className="mkt-mock-meta" style={{ marginLeft: 'auto' }}>6 sources cited</span>
        </div>
      </div>
    </div>
  );
}
