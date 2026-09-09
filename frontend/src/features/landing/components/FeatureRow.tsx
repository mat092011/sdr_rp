import type { ReactNode } from 'react';
import { Reveal } from './Reveal';
import { CapBadge } from './CapBadge';

/**
 * One alternating text/mock row on /platform.
 *
 * Ported to the `--mkt-*` layer 2026-09-06. The icon tile lost its brand gradient
 * and its `0 4px 20px` glow for a flat action-blue square: this surface separates
 * by lightness and hairlines, and a glowing tile was the dark page's idea of
 * emphasis.
 *
 * `direction: rtl` is how the row flips, and it is deliberately reset to `ltr` on
 * both children — the property is being used to reverse grid order, not to set
 * text direction, and without the reset it would reorder punctuation inside the
 * copy as well.
 */
export function FeatureRow({
  icon,
  label,
  title,
  subtitle,
  caps,
  mockUI,
  reverse = false,
  delay = 0,
}: {
  icon: ReactNode;
  label: string;
  title: string;
  subtitle: string;
  caps: string[];
  mockUI: ReactNode;
  reverse?: boolean;
  delay?: number;
}) {
  return (
    <Reveal delay={delay}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(17.5rem, 1fr))',
          gap: '3rem',
          alignItems: 'center',
          direction: reverse ? 'rtl' : 'ltr',
        }}
      >
        <div style={{ direction: 'ltr' }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 11,
              background: 'var(--color-mkt-action)',
              color: 'var(--color-mkt-on-action)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '1.25rem',
            }}
          >
            {icon}
          </div>
          <div className="mkt-eyebrow" style={{ marginBottom: '0.5rem' }}>
            {label}
          </div>
          <h3 className="mkt-h2" style={{ fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', marginBottom: '1rem' }}>
            {title}
          </h3>
          <p style={{ fontSize: '0.95rem', color: 'var(--color-mkt-pencil)', lineHeight: 1.75, marginBottom: '1.5rem' }}>
            {subtitle}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {caps.map((c) => (
              <CapBadge key={c}>{c}</CapBadge>
            ))}
          </div>
        </div>

        <div style={{ direction: 'ltr' }}>{mockUI}</div>
      </div>
    </Reveal>
  );
}
