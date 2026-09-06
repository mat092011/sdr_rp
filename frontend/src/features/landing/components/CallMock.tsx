/**
 * A call in progress: who is on the line, how long it has been running, and what
 * was just said.
 *
 * `TrainMock` next door is a transcript — turns in bubbles, read after the fact.
 * This is the live surface, and the difference is the point of showcase step one:
 * the claim is realism, and a chat log does not look like a phone call. Hence a
 * running timer, a level meter that is mid-syllable, and a transcript with one
 * unfinished word in it.
 *
 * English inside, like every mock here: these are drawn screenshots of a product
 * whose interface is English, not translatable page copy.
 */

/** A frozen frame of a level meter. Twenty bars, drawn from one fixed pattern so
    two renders are identical — this is a picture of audio, not audio. */
const LEVELS = [
  0.30, 0.55, 0.82, 0.61, 0.38, 0.72, 0.95, 0.68, 0.44, 0.58,
  0.86, 0.51, 0.33, 0.64, 0.90, 0.47, 0.29, 0.55, 0.40, 0.26,
];

export function CallMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <span
          aria-hidden="true"
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: 'var(--color-mkt-action)',
            flexShrink: 0,
          }}
        />
        <span className="mkt-mock-label" style={{ fontSize: '0.8rem' }}>
          Sarah Chen · VP Operations
        </span>
        <span className="mkt-mock-meta" style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
          02:14
        </span>
      </div>

      <div className="mkt-mock-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem' }}>
          <span className="mkt-mock-meta" style={{ width: 68 }}>Prospect</span>
          {/* Bars are a fixed 3px and centred on their own axis. Letting them
              flex to fill produced 25px-wide blocks — a bar chart, not a level
              meter; the reading depends on the bars being thinner than the gaps
              are tall. */}
          <span
            aria-hidden="true"
            style={{ display: 'flex', alignItems: 'center', gap: 4, height: 34, flex: 1 }}
          >
            {LEVELS.map((level, i) => (
              <span
                key={i}
                style={{
                  width: 3,
                  height: `${Math.round(level * 100)}%`,
                  minHeight: 3,
                  borderRadius: 2,
                  background: 'var(--color-mkt-action)',
                  // The meter reads as one sound, so the bars fade with height
                  // rather than each carrying its own colour.
                  opacity: 0.3 + level * 0.6,
                }}
              />
            ))}
          </span>
        </div>

        <div
          style={{
            padding: '0.7rem 0.85rem',
            borderRadius: '0.75rem',
            background: 'var(--color-mkt-card)',
          }}
        >
          <div className="mkt-mock-meta" style={{ marginBottom: '0.35rem' }}>LIVE TRANSCRIPT</div>
          <p style={{ margin: 0 }}>
            &ldquo;We&rsquo;re pretty happy with what we have. What makes you think we&rsquo;d need to
            switch<span style={{ color: 'var(--color-mkt-faint)' }}>…</span>&rdquo;
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: '0.85rem', alignItems: 'center' }}>
          <span className="mkt-mock-chip" data-on="">Hold to speak</span>
          <span className="mkt-mock-chip">Mute</span>
          <span className="mkt-mock-meta" style={{ marginLeft: 'auto' }}>Objection handling · Hard</span>
        </div>
      </div>
    </div>
  );
}
