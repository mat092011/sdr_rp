import { Reveal } from './Reveal';
import { CapBadge } from './CapBadge';

export function FeatureRow({
  icon, label, title, subtitle, caps, mockUI, reverse = false, delay = 0,
}: {
  icon: React.ReactNode;
  label: string;
  title: string;
  subtitle: string;
  caps: string[];
  mockUI: React.ReactNode;
  reverse?: boolean;
  delay?: number;
}) {
  return (
    <Reveal delay={delay}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '3rem',
        alignItems: 'center',
        direction: reverse ? 'rtl' : 'ltr',
      }}>
        <div style={{ direction: 'ltr' }}>
          <div style={{
            width: 44, height: 44, borderRadius: 11,
            background: 'var(--brand-gradient)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 20px rgb(var(--brand-600-rgb) / 0.35)',
            marginBottom: '1.25rem',
          }}>
            {icon}
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '0.72rem', color: 'var(--brand)', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
            {label}
          </div>
          <h3 style={{
            fontFamily: 'var(--font-display)', fontWeight: 700,
            fontSize: 'clamp(1.6rem, 3vw, 2.25rem)',
            color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em', lineHeight: 1.15,
            marginBottom: '1rem',
          }}>
            {title}
          </h3>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '0.95rem', color: 'rgb(var(--text-muted))', lineHeight: 1.75, marginBottom: '1.5rem' }}>
            {subtitle}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {caps.map(c => <CapBadge key={c}>{c}</CapBadge>)}
          </div>
        </div>

        <div style={{ direction: 'ltr' }}>
          {mockUI}
        </div>
      </div>
    </Reveal>
  );
}
