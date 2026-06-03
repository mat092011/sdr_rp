import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { BRAND } from '../../../i18n';

export function HowItWorksSection() {
  const { t } = useTranslation('landing');
  const stepsData = t('howItWorks.steps', { returnObjects: true, brand: BRAND }) as { title: string; body: string }[];
  const steps = stepsData.map((step, idx) => ({
    num: String(idx + 1).padStart(2, '0'),
    title: step.title,
    body: step.body,
  }));

  return (
    <section id="how-it-works" style={{ padding: '7rem 2rem', maxWidth: 900, margin: '0 auto' }}>
      <Reveal>
        <div style={{ textAlign: 'center', marginBottom: '4rem' }}>
          <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgb(var(--brand-600-rgb))', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to right, transparent, rgb(var(--brand-600-rgb)))' }} />
            {t('howItWorks.label')}
            <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to left, transparent, rgb(var(--brand-600-rgb)))' }} />
          </div>
          <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em' }}>
            {t('howItWorks.headline')}
          </h2>
        </div>
      </Reveal>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {steps.map(({ num, title, body }, i) => (
          <Reveal key={num} delay={i * 120}>
            <div style={{
              display: 'grid', gridTemplateColumns: '80px 1fr', gap: '2rem', alignItems: 'start',
              padding: '2rem', borderRadius: 16, background: 'rgb(var(--surface-card) / 0.3)', border: '1px solid rgb(var(--brand-rgb) / 0.1)',
            }}>
              <div style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: '2.5rem', color: 'rgb(var(--brand-600-rgb) / 0.35)', lineHeight: 1 }}>
                {num}
              </div>
              <div>
                <h3 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.125rem', color: 'rgb(var(--text-primary))', marginBottom: '0.5rem' }}>{title}</h3>
                <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: 'rgb(var(--text-muted))', lineHeight: 1.7, margin: 0 }}>{body}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
