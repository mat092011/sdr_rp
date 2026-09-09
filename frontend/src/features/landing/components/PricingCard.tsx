import { Reveal } from './Reveal';

/**
 * The plan card. There is one plan and no figure to print, so what the card
 * carries is the list of what a workspace includes.
 *
 * Ported to the `--mkt-*` layer 2026-09-06. The highlighted variant used to
 * announce itself with a blue-to-cyan gradient fill, a cyan border and a
 * `0 0 60px` bloom — three signals for a card that is the only card on the page.
 * It is a step in lightness and an action-blue edge now, which is the whole
 * emphasis vocabulary this surface has.
 */

const CHECK = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--accent-cyan-rgb))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const CROSS = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-mkt-faint)" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export interface Plan {
  name: string;
  // Optional since pricing moved to a negotiated call: a plan with nothing to
  // quote renders the description where the figure used to be.
  price?: string;
  period?: string;
  description: string;
  badge?: string;
  highlight?: boolean;
  cta: string;
  features: Array<{ label: string; included: boolean; note?: string }>;
}

export function PricingCard({ plan, delay, onCtaClick }: { plan: Plan; delay: number; onCtaClick: () => void }) {
  return (
    <Reveal delay={delay}>
      <div
        style={{
          borderRadius: 'var(--radius-mkt-container)',
          background: plan.highlight ? 'var(--color-mkt-card)' : 'var(--color-mkt-canvas)',
          border: `1px solid ${plan.highlight ? 'var(--color-mkt-action)' : 'var(--color-mkt-hairline)'}`,
          padding: '2rem',
          position: 'relative',
        }}
      >
        {plan.badge && (
          <div
            style={{
              position: 'absolute',
              top: -13,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'var(--color-mkt-action)',
              color: 'var(--color-mkt-on-action)',
              fontSize: '0.72rem',
              fontWeight: 600,
              padding: '0.25rem 0.9rem',
              borderRadius: 999,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
            }}
          >
            {plan.badge}
          </div>
        )}

        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--color-mkt-ink)', marginBottom: '0.4rem' }}>
            {plan.name}
          </div>
          {plan.price && (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginBottom: '0.75rem' }}>
              <span style={{ fontWeight: 700, fontSize: '2.75rem', color: 'var(--color-mkt-ink)', letterSpacing: '-0.03em' }}>
                {plan.price}
              </span>
              {plan.period && (
                <span style={{ fontSize: '0.9rem', color: 'var(--color-mkt-pencil)' }}>{plan.period}</span>
              )}
            </div>
          )}
          <p style={{ fontSize: '0.85rem', color: 'var(--color-mkt-pencil)', lineHeight: 1.6, margin: 0 }}>
            {plan.description}
          </p>
        </div>

        {/* The card's own fill carries the emphasis; the button carries the action.
            Both doing it said the same thing twice. */}
        <button
          type="button"
          onClick={onCtaClick}
          className={`mkt-btn w-full mb-7 ${plan.highlight ? 'mkt-btn-primary' : 'mkt-btn-ghost'}`}
        >
          {plan.cta}
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {plan.features.map((f) => (
            <div key={f.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ flexShrink: 0, display: 'flex' }}>{f.included ? CHECK : CROSS}</span>
              <span
                style={{
                  fontSize: '0.85rem',
                  color: f.included ? 'var(--color-mkt-ink)' : 'var(--color-mkt-faint)',
                }}
              >
                {f.label}
                {f.note && (
                  <span style={{ color: 'var(--color-mkt-pencil)', fontSize: '0.78rem', marginLeft: 6 }}>
                    ({f.note})
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Reveal>
  );
}
