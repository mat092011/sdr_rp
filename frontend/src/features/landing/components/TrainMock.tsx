/**
 * The Train transcript — the call after it happened, in turns.
 *
 * `CallMock` next door is the same feature mid-call; this one is the record. Both
 * exist because the landing's showcase needed the live surface and /platform needs
 * the artefact, and one component cannot be both without being neither.
 *
 * Rebuilt on the shared `.mkt-mock` chrome 2026-09-06. Its "live" dot carried
 * `animation: pulse 2s infinite` — a heartbeat under a transcript of a call that
 * has already ended, and the last hand-typed duration literal on this page.
 */

const TURNS = [
  { from: 'buyer', text: "Thanks for reaching out. We're actually pretty happy with our current solution — what makes you think we'd need to switch?" },
  { from: 'rep', text: "Totally fair. I'm not here to push a switch — just to understand if there's a gap. What's your current outbound volume per rep per week?" },
  { from: 'buyer', text: 'Maybe 80–100 emails. Takes up most of their morning.' },
  { from: 'rep', text: 'That makes sense. What if that morning dropped to 20 minutes and volume tripled — what would your team do with the time back?' },
] as const;

export function TrainMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <span className="mkt-mock-label" style={{ fontSize: '0.8rem' }}>Call transcript</span>
        <span className="mkt-mock-meta">AI buyer: Sarah, VP Ops</span>
      </div>

      <div
        className="mkt-mock-body"
        style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '15rem', overflowY: 'auto' }}
      >
        {TURNS.map((turn, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: turn.from === 'rep' ? 'flex-end' : 'flex-start' }}>
            <div
              style={{
                maxWidth: '82%',
                padding: '0.5rem 0.75rem',
                borderRadius: 10,
                fontSize: '0.78rem',
                lineHeight: 1.55,
                // The rep is the reader's own side, so it is the one that carries
                // the fill. The buyer is the page's ground with an edge.
                background: turn.from === 'rep' ? 'var(--color-mkt-action)' : 'var(--color-mkt-card)',
                color: turn.from === 'rep' ? 'var(--color-mkt-on-action)' : 'var(--color-mkt-ink)',
              }}
            >
              {turn.text}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
