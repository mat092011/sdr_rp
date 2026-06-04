import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { FeatureCard } from './FeatureCard';

const DARKER_BG = 'rgb(var(--surface-page-alt))';

export function FeaturesSection() {
  const { t } = useTranslation('landing');
  const generateCaps = t('features.generate.capabilities', { returnObjects: true }) as string[];
  const researchCaps = t('features.research.capabilities', { returnObjects: true }) as string[];
  const trainCaps = t('features.train.capabilities', { returnObjects: true }) as string[];

  return (
    <section id="features" style={{ padding: '5rem 2rem 7rem', background: DARKER_BG }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
            <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgb(var(--brand-600-rgb))', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to right, transparent, rgb(var(--brand-600-rgb)))' }} />
              {t('features.label')}
              <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to left, transparent, rgb(var(--brand-600-rgb)))' }} />
            </div>
            <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(2rem, 4vw, 3rem)', color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em', lineHeight: 1.1 }}>
              {t('features.headlineLine1')}<br />{t('features.headlineLine2')}
            </h2>
          </div>
        </Reveal>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
          <FeatureCard
            delay={0}
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
            }
            title={t('features.generate.title')}
            description={t('features.generate.description')}
            capabilities={generateCaps}
          />
          <FeatureCard
            delay={100}
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                <line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" />
              </svg>
            }
            title={t('features.research.title')}
            description={t('features.research.description')}
            capabilities={researchCaps}
          />
          <FeatureCard
            delay={200}
            icon={
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.62 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
            }
            title={t('features.train.title')}
            description={t('features.train.description')}
            capabilities={trainCaps}
          />
        </div>
      </div>
    </section>
  );
}
