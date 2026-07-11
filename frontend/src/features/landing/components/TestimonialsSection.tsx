import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { BRAND } from '../../../i18n';

const DARKER_BG = 'rgb(var(--surface-page-alt))';

interface Item { quote: string; name: string; role: string }

function Avatar({ name }: { name: string }) {
  return (
    <div style={{
      width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
      background: 'var(--brand-gradient)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1rem', color: '#fff',
      boxShadow: '0 4px 14px rgb(var(--brand-600-rgb) / 0.4)',
    }}>
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

function Card({ quote, name, role, featured }: Item & { featured?: boolean }) {
  return (
    <div style={{
      padding: featured ? '2.5rem' : '1.75rem',
      borderRadius: 20,
      background: 'rgb(var(--surface-card) / 0.5)',
      border: '1px solid rgb(var(--brand-rgb) / 0.12)',
      backdropFilter: 'blur(12px)',
      height: '100%',
      display: 'flex', flexDirection: 'column', gap: '1.5rem',
    }}>
      <svg width={featured ? 40 : 28} height={featured ? 40 : 28} viewBox="0 0 24 24" fill="rgb(var(--brand-600-rgb) / 0.4)" aria-hidden="true">
        <path d="M9.5 4C6 4 3 7 3 10.5V20h8v-9H7c0-2 1.5-3.5 3.5-3.5V4zm10 0C16 4 13 7 13 10.5V20h8v-9h-4c0-2 1.5-3.5 3.5-3.5V4z" />
      </svg>
      <p style={{
        fontFamily: 'var(--font-display)',
        fontSize: featured ? 'clamp(1.15rem, 2vw, 1.4rem)' : '0.95rem',
        color: featured ? 'rgb(var(--text-primary))' : 'rgb(var(--text-secondary))',
        lineHeight: 1.6, margin: 0, flex: 1, fontWeight: featured ? 500 : 400,
        letterSpacing: featured ? '-0.01em' : 0,
      }}>
        {quote}
      </p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Avatar name={name} />
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.9rem', color: 'rgb(var(--text-primary))' }}>{name}</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '0.8rem', color: 'var(--brand)' }}>{role}</div>
        </div>
      </div>
    </div>
  );
}

export function TestimonialsSection() {
  const { t } = useTranslation('landing');
  const items = t('testimonials.items', { returnObjects: true, brand: BRAND }) as Item[];
  const [featured, ...rest] = items;

  return (
    <section style={{ padding: 'var(--section-pad) 1.5rem', background: DARKER_BG }}>
      <div style={{ maxWidth: 'var(--container)', margin: '0 auto' }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'var(--fs-h2)', color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em' }}>
              {t('testimonials.headline')}
            </h2>
          </div>
        </Reveal>

        <div className="lp-testi-grid">
          <Reveal className="lp-testi-feature">
            {featured && <Card {...featured} featured />}
          </Reveal>
          <div className="lp-testi-stack">
            {rest.map((item, i) => (
              <Reveal key={item.name} delay={120 + i * 120}>
                <Card {...item} />
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
