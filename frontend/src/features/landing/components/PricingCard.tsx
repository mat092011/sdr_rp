import { Reveal } from './Reveal';

const CHECK = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--accent-cyan-rgb))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const CROSS = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--text-muted) / 0.25)" strokeWidth="2" strokeLinecap="round">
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
      <div style={{
        borderRadius: 20,
        background: plan.highlight
          ? 'linear-gradient(160deg, rgb(var(--brand-600-rgb) / 0.22) 0%, rgb(var(--brand-gradient-end-rgb) / 0.08) 100%)'
          : 'rgb(var(--surface-card) / 0.55)',
        border: plan.highlight
          ? '1px solid rgb(var(--accent-rgb) / 0.5)'
          : '1px solid rgb(var(--brand-rgb) / 0.12)',
        padding: '2rem',
        position: 'relative',
        boxShadow: plan.highlight ? '0 0 60px rgb(var(--brand-600-rgb) / 0.18)' : 'none',
      }}>
        {plan.badge && (
          <div style={{
            position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)',
            background: 'var(--brand-gradient)',
            color: 'white', fontSize: '0.72rem', fontFamily: 'var(--font-display)',
            fontWeight: 600, padding: '0.25rem 0.9rem', borderRadius: 999,
            letterSpacing: '0.06em', textTransform: 'uppercase',
            boxShadow: '0 0 20px rgb(var(--brand-600-rgb) / 0.4)',
            whiteSpace: 'nowrap',
          }}>
            {plan.badge}
          </div>
        )}

        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.1rem', color: 'rgb(var(--text-primary))', marginBottom: '0.4rem' }}>
            {plan.name}
          </div>
          {plan.price && (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginBottom: '0.75rem' }}>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '2.75rem', color: 'rgb(var(--text-primary))', letterSpacing: '-0.03em' }}>
                {plan.price}
              </span>
              {plan.period && (
                <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.9rem', color: 'rgb(var(--text-muted))' }}>{plan.period}</span>
              )}
            </div>
          )}
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', color: 'rgb(var(--text-muted))', lineHeight: 1.6, margin: 0 }}>
            {plan.description}
          </p>
        </div>

        <button
          onClick={onCtaClick}
          style={{
            width: '100%', padding: '0.75rem', borderRadius: 11,
            fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.9rem',
            cursor: 'pointer', marginBottom: '1.75rem',
            border: 'none', transition: 'all var(--dur-base) ease',
            background: plan.highlight
              ? 'var(--brand-gradient)'
              : 'rgb(var(--brand-rgb) / 0.1)',
            color: plan.highlight ? 'white' : 'rgb(var(--text-muted))',
            boxShadow: plan.highlight ? '0 0 30px rgb(var(--brand-600-rgb) / 0.35)' : 'none',
            outline: plan.highlight ? 'none' : '1px solid rgb(var(--brand-rgb) / 0.2)',
          }}
          onMouseEnter={e => {
            const el = e.currentTarget as HTMLElement;
            el.style.transform = 'translateY(-2px)';
            if (plan.highlight) el.style.boxShadow = '0 0 50px rgb(var(--brand-600-rgb) / 0.5)';
            else { el.style.background = 'rgb(var(--brand-rgb) / 0.18)'; el.style.color = 'rgb(var(--text-primary))'; }
          }}
          onMouseLeave={e => {
            const el = e.currentTarget as HTMLElement;
            el.style.transform = 'none';
            if (plan.highlight) el.style.boxShadow = '0 0 30px rgb(var(--brand-600-rgb) / 0.35)';
            else { el.style.background = 'rgb(var(--brand-rgb) / 0.1)'; el.style.color = 'rgb(var(--text-muted))'; }
          }}
        >
          {plan.cta}
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {plan.features.map(f => (
            <div key={f.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ flexShrink: 0 }}>{f.included ? CHECK : CROSS}</span>
              <span style={{
                fontFamily: 'var(--font-display)', fontSize: '0.85rem',
                color: f.included ? 'rgb(var(--text-secondary))' : 'rgb(var(--text-muted) / 0.45)',
              }}>
                {f.label}
                {f.note && <span style={{ color: 'rgb(var(--text-muted) / 0.45)', fontSize: '0.78rem', marginLeft: 6 }}>({f.note})</span>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Reveal>
  );
}
