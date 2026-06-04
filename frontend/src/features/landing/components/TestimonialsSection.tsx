import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { BRAND } from '../../../i18n';

const DARKER_BG = 'rgb(var(--surface-page-alt))';

export function TestimonialsSection() {
  const { t } = useTranslation('landing');
  const itemsData = t('testimonials.items', { returnObjects: true, brand: BRAND }) as { quote: string; name: string; role: string }[];
  const items = itemsData.map((item, idx) => ({ ...item, delay: idx * 100 }));

  return (
    <section style={{ padding: '5rem 2rem 7rem', background: DARKER_BG }}>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
            <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em' }}>
              {t('testimonials.headline')}
            </h2>
          </div>
        </Reveal>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
          {items.map(({ quote, name, role, delay }) => (
            <Reveal key={name} delay={delay}>
              <div style={{
                padding: '2rem',
                borderRadius: 20,
                background: 'rgb(var(--surface-card) / 0.5)',
                border: '1px solid rgb(var(--brand-rgb) / 0.12)',
                backdropFilter: 'blur(12px)',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: '1.5rem',
              }}>
                <div style={{ color: 'rgb(var(--brand-600-rgb))', fontSize: '2rem', lineHeight: 1, fontFamily: 'Georgia, serif' }}>"</div>
                <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.95rem', color: 'rgb(var(--text-secondary))', lineHeight: 1.75, margin: 0, flex: 1 }}>
                  {quote}
                </p>
                <div>
                  <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.9rem', color: 'rgb(var(--text-primary))' }}>{name}</div>
                  <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--brand)' }}>{role}</div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
