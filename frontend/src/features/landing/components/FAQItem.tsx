import { useState } from 'react';
import { Reveal } from './Reveal';

const DARK_BG = 'rgb(var(--surface-page))';

export function FAQItem({ q, a, delay }: { q: string; a: string; delay: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Reveal delay={delay}>
      <div
        style={{ background: DARK_BG, cursor: 'pointer', transition: 'background var(--dur-base)' }}
        onClick={() => setOpen(v => !v)}
        onMouseEnter={e => (e.currentTarget.style.background = 'rgb(var(--surface-card))')}
        onMouseLeave={e => (e.currentTarget.style.background = DARK_BG)}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem 1.5rem', gap: 16 }}>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.95rem', color: 'rgb(var(--text-primary))' }}>{q}</span>
          <span style={{ color: 'var(--brand)', fontSize: '1.25rem', flexShrink: 0, transform: open ? 'rotate(45deg)' : 'none', transition: 'transform var(--dur-base)', lineHeight: 1 }}>+</span>
        </div>
        {open && (
          <div style={{ padding: '0 1.5rem 1.25rem' }}>
            <p style={{ fontFamily: 'var(--font-display)', fontSize: '0.875rem', color: 'rgb(var(--text-muted))', lineHeight: 1.75, margin: 0 }}>{a}</p>
          </div>
        )}
      </div>
    </Reveal>
  );
}
