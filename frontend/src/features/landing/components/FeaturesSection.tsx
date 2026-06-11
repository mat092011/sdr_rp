import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { FeatureShowcase } from './FeatureShowcase';

const DARKER_BG = 'rgb(var(--surface-page-alt))';

export function FeaturesSection() {
  const { t } = useTranslation('landing');

  return (
    <section id="features" style={{ padding: 'var(--section-pad) 1.5rem', background: DARKER_BG }}>
      <div style={{ maxWidth: 'var(--container)', margin: '0 auto' }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '0.75rem', color: 'rgb(var(--brand-600-rgb))', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to right, transparent, rgb(var(--brand-600-rgb)))' }} />
              {t('features.label')}
              <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to left, transparent, rgb(var(--brand-600-rgb)))' }} />
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'var(--fs-h2)', color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em', lineHeight: 1.1 }}>
              {t('features.headlineLine1')}<br />{t('features.headlineLine2')}
            </h2>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <FeatureShowcase />
        </Reveal>
      </div>
    </section>
  );
}
