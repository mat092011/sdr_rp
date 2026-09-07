/**
 * The Train call, as the product now draws it.
 *
 * This used to be an invented panel: a header row, a level meter and a line of
 * transcript, arranged the way a marketing card wants rather than the way the
 * screen is. It is the actual screen now — the same daisyUI handset the call runs
 * on (`.nb-phone` in `index.css`), the same two keys on it, the same warmth meter
 * beside it. The device is shared rather than redrawn precisely so this cannot
 * drift into a picture of a product that no longer exists, which is what the
 * version it replaces had already quietly become.
 *
 * The one thing that is *not* the app's is the type scale: `.tp-screen` sizes its
 * text as a fraction of the device, and at 156px wide that puts the timer at six
 * pixels. `.mkt-phone-screen` in `landing.css` sets it in absolute units instead.
 *
 * English inside, like every mock here: these are drawn screenshots of a product
 * whose interface is English, not translatable page copy.
 */

const SignalGlyph = (
  <span
    aria-hidden="true"
    style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 1.5, height: 8 }}
  >
    {[32, 55, 78, 100].map((h) => (
      <span
        key={h}
        style={{
          width: 2,
          height: `${h}%`,
          borderRadius: 1,
          background: 'currentColor',
        }}
      />
    ))}
  </span>
);

const MicGlyph = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2a3 3 0 013 3v6a3 3 0 01-6 0V5a3 3 0 013-3z" />
    <path d="M19 11a7 7 0 01-14 0M12 18v4" />
  </svg>
);

const EndGlyph = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" style={{ transform: 'rotate(135deg)' }}>
    <path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.4 21 3 13.6 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
  </svg>
);

export function CallMock() {
  return (
    <div className="mkt-mock">
      <div className="mkt-mock-bar">
        <span
          aria-hidden="true"
          style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-mkt-action)', flexShrink: 0 }}
        />
        <span className="mkt-mock-label" style={{ fontSize: '0.8rem' }}>Cold call · Hard</span>
        <span className="mkt-mock-meta" style={{ marginLeft: 'auto' }}>Hands-free</span>
      </div>

      <div className="mkt-mock-body" style={{ display: 'flex', gap: '1.1rem', alignItems: 'stretch' }}>
        <div className="mockup-phone nb-phone mkt-phone" aria-hidden="true">
          <div className="mockup-phone-camera" />
          <div className="mockup-phone-display">
            <div className="mkt-phone-screen">
              <p className="mkt-phone-status">
                {SignalGlyph}
                On the line
              </p>
              <div className="mkt-phone-who">
                <span className="mkt-phone-avatar">S</span>
                <div>
                  <p className="mkt-phone-name">Sarah Chen</p>
                  <p className="mkt-phone-sub">VP Operations</p>
                  <p className="mkt-phone-sub">Northwind Freight</p>
                </div>
                <p className="mkt-phone-timer">02:14</p>
              </div>
              <div className="mkt-phone-keys">
                <span className="mkt-phone-key">{MicGlyph}</span>
                <span className="mkt-phone-key" data-tone="end">{EndGlyph}</span>
              </div>
            </div>
          </div>
        </div>

        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
          }}
        >
          {/* The warmth meter, which is the whole of what the rep gets to read
              while the call runs — and the reason the transcript below it is
              drawn closed rather than open. */}
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <span className="mkt-mock-meta" style={{ letterSpacing: '0.1em' }}>WARMTH</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--color-mkt-ink)' }}>
                6.4
              </span>
            </div>
            <span
              aria-hidden="true"
              style={{
                display: 'block',
                marginTop: '0.35rem',
                height: 8,
                borderRadius: 4,
                background: 'var(--color-mkt-card)',
                overflow: 'hidden',
              }}
            >
              <span
                style={{
                  display: 'block',
                  width: '64%',
                  height: '100%',
                  borderRadius: 4,
                  background: 'var(--color-mkt-action)',
                }}
              />
            </span>
          </div>

          <div style={{ padding: '0.6rem 0.75rem', borderRadius: '0.75rem', background: 'var(--color-mkt-card)' }}>
            <div className="mkt-mock-meta" style={{ marginBottom: '0.3rem' }}>LIVE TRANSCRIPT</div>
            <p style={{ margin: 0 }}>
              &ldquo;We&rsquo;re pretty happy with what we have. What makes you think we&rsquo;d need to
              switch<span style={{ color: 'var(--color-mkt-faint)' }}>…</span>&rdquo;
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 'auto', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mkt-mock-chip" data-on="">Objection handling</span>
            <span className="mkt-mock-chip">Barge-in</span>
            <span className="mkt-mock-chip">de · ru · uk · en</span>
          </div>
        </div>
      </div>
    </div>
  );
}
