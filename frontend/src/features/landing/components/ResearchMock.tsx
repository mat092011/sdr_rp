/**
 * Buying signals found for one account, newest first.
 *
 * Rebuilt on the marketing token layer 2026-09-06. What it looked like before was
 * a translucent card with `backdrop-filter: blur(12px)` and neon dots — glass
 * built for a dark page, refracting nothing once the surface went light, and
 * grading its signals in `--accent-cyan-rgb`, which measures 1.68:1 there.
 *
 * Strength is now carried by ink weight rather than by hue. Three colours of dot
 * were three things to look up; a signal that matters is simply darker.
 */

const SIGNALS = [
  { label: 'Series B — $42M raised', strength: 'high', ago: '3d ago' },
  { label: 'Hiring 12 SDRs in EU', strength: 'high', ago: '1w ago' },
  { label: 'Migrated to Snowflake', strength: 'med', ago: '2w ago' },
  { label: 'New VP Sales hired', strength: 'med', ago: '3w ago' },
  { label: 'Tech stack: Salesforce, Outreach', strength: 'low', ago: '1mo ago' },
] as const;

const DOT: Record<string, { background: string; opacity: number }> = {
  high: { background: 'var(--color-mkt-action)', opacity: 1 },
  med: { background: 'var(--color-mkt-action)', opacity: 0.45 },
  low: { background: 'var(--color-mkt-faint)', opacity: 0.5 },
};

export function ResearchMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar" style={{ alignItems: 'flex-start' }}>
        <div>
          <div className="mkt-mock-label" style={{ fontSize: '0.85rem' }}>Stackline</div>
          <div className="mkt-mock-meta">stackline.com · 340 employees · SaaS</div>
        </div>
        <span className="mkt-mock-chip" data-on="" style={{ marginLeft: 'auto' }}>
          HIGH SIGNAL
        </span>
      </div>

      <div className="mkt-mock-body" style={{ paddingBlock: '0.5rem' }}>
        {SIGNALS.map((s) => (
          <div key={s.label} className="mkt-mock-row">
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
      </div>
    </div>
  );
}
