import { useId, useState } from 'react';
import { Reveal } from './Reveal';

/**
 * One question in the pricing FAQ.
 *
 * Ported to the `--mkt-*` layer 2026-09-06, and the accessibility half of that is
 * the larger change. It was a `<div>` with an `onClick`: not focusable, not
 * reachable by keyboard, not announced as expandable, and not operable by Enter or
 * Space. It is a `<button>` with `aria-expanded` and `aria-controls` now, which is
 * also what lets the hover styling move out of two mouse handlers into CSS that
 * `:focus-visible` can share.
 */
export function FAQItem({ q, a, delay }: { q: string; a: string; delay: number }) {
  const [open, setOpen] = useState(false);
  const panelId = `faq-${useId().replace(/:/g, '')}`;

  return (
    <Reveal delay={delay}>
      <div style={{ background: 'var(--color-mkt-canvas)' }}>
        <button
          type="button"
          className="mkt-faq-trigger"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--color-mkt-ink)' }}>{q}</span>
          <span
            aria-hidden="true"
            style={{
              color: 'var(--color-mkt-action)',
              fontSize: '1.25rem',
              flexShrink: 0,
              lineHeight: 1,
              transform: open ? 'rotate(45deg)' : 'none',
              transition: 'transform var(--dur-base) ease',
            }}
          >
            +
          </span>
        </button>
        {open && (
          <div id={panelId} style={{ padding: '0 1.5rem 1.25rem' }}>
            <p style={{ fontSize: '0.875rem', color: 'var(--color-mkt-pencil)', lineHeight: 1.75, margin: 0 }}>
              {a}
            </p>
          </div>
        )}
      </div>
    </Reveal>
  );
}
