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
 * RECOLOURED 2026-09-07. The warmth bar was `--color-mkt-action`, which is the
 * one colour warmth is never allowed to be: the meter's entire job is to say cold,
 * neutral or warm, and `warmthColor()` cuts it at 4 and 7 into red, amber and
 * green. A blue warmth bar is a thermometer with the mercury painted over. 7.8 is
 * chosen rather than the 6.4 it carried because a card that shows the meter should
 * show it saying something, and "warm, and here is the line that got it there" is
 * the claim the copy beside it makes.
 *
 * The bar takes `--color-success-on` where the app's takes `--color-success` — the
 * substitution is argued once, beside `.mkt-mock-meter` in `index.css`: the 500s
 * do not survive the light card at 3:1.
 *
 * The one other thing that is not the app's is the type scale: `.tp-screen` sizes
 * its text as a fraction of the device, and at 156px wide that puts the timer at
 * six pixels. `.mkt-phone-screen` in `landing.css` sets it in absolute units.
 *
 * English inside, like every mock here: these are drawn screenshots of a product
 * whose interface is English, not translatable page copy.
 */

import { MockTitle } from './MockTitle';

const SignalGlyph = (
  <span
    aria-hidden="true"
    style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 1.5, height: 8 }}
  >
    {[32, 55, 78, 100].map((h) => (
      <span key={h} style={{ width: 2, height: `${h}%`, borderRadius: 1, background: 'currentColor' }} />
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
        <MockTitle feature="train" />
        <span
          aria-hidden="true"
          style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-success-on)', flexShrink: 0 }}
        />
        <span className="mkt-mock-meta">Cold call</span>
        <span className="mkt-mock-tag" data-tone="bad">Hard</span>
        <span className="mkt-mock-meta">Hands-free</span>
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

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {/* The warmth meter — the whole of what the rep gets to read while the
              call runs, and the reason the transcript below it is drawn closed
              rather than open. Number, word and bar: three carriers, so the colour
              is never the only thing saying which way this is going. */}
          <div className="mkt-mock-stat" data-tone="ok" data-score="ok">
            {/* Grouped left, not spread to the card's two edges. The deck shears
                every card by 6°, so a row's right end lands `width · tan 6°` — two
                text rows — below its left end, and a value parked opposite its own
                label stops reading as that label's value. */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem' }}>
              <span className="mkt-mock-head" style={{ color: 'var(--color-success-on)' }}>Warmth</span>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', color: 'var(--color-success-on)' }}>
                <span className="mkt-mock-figure" style={{ fontSize: '1.25rem', color: 'inherit' }}>7.8</span>
                <span style={{ fontSize: '0.7rem', fontWeight: 600, letterSpacing: '0.04em' }}>WARM</span>
              </span>
            </div>
            <span aria-hidden="true" className="mkt-mock-meter" style={{ marginTop: '0.4rem', background: 'rgb(255 255 255 / 0.65)' }}>
              <span style={{ width: '78%' }} />
            </span>
          </div>

          <div>
            <div className="mkt-mock-head" style={{ marginBottom: '0.35rem' }}>Live transcript</div>
            {/* Two turns, not one. A single quoted line is an epigraph; the pair is
                the thing the step is claiming — the buyer pushes, the rep is still
                in the call, and the meter above moved because of it. */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <span className="mkt-mock-head" style={{ flex: '0 0 3.1rem', paddingTop: '0.12rem' }}>Buyer</span>
                <p style={{ margin: 0, color: 'var(--color-mkt-ink)' }}>
                  &ldquo;We&rsquo;re pretty happy with what we have. What makes you think we&rsquo;d need
                  to switch?&rdquo;
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <span className="mkt-mock-head" style={{ flex: '0 0 3.1rem', paddingTop: '0.12rem' }}>You</span>
                <p style={{ margin: 0, color: 'var(--color-mkt-pencil)' }}>
                  &ldquo;Fair. What are you measuring happy on right now<span style={{ color: 'var(--color-mkt-faint)' }}>…</span>&rdquo;
                </p>
              </div>
            </div>
            <p className="mkt-mock-meta" style={{ marginTop: '0.5rem', whiteSpace: 'normal' }}>
              Objection handled — warmth moved +1.4 on this turn.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 'auto', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mkt-mock-tag" data-tone="warn">Objection</span>
            <span className="mkt-mock-tag">Barge-in</span>
            <span className="mkt-mock-tag">de · ru · uk · en</span>
          </div>
        </div>
      </div>
    </div>
  );
}
