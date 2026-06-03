import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { Counter } from './Counter';

export function StatsSection() {
  const { t } = useTranslation('landing');
  const stats = [
    { val: 847, suffix: '+', label: t('stats.companies') },
    { val: 2.4, suffix: 'M+', label: t('stats.emails') },
    { val: 94, suffix: '%', label: t('stats.satisfaction') },
    { val: 320, suffix: '%', label: t('stats.replyLift') },
  ];
  return (
    <section style={{ padding: '6rem 2rem', maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem' }}>
        {stats.map(({ val, suffix, label }) => (
          <Reveal key={label}>
            <div style={{ textAlign: 'center', padding: '2rem 1rem', borderRadius: 16, background: 'rgb(var(--surface-card) / 0.4)', border: '1px solid rgb(var(--brand-rgb) / 0.1)' }}>
              <div style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: 'clamp(2rem, 5vw, 3rem)', fontWeight: 400, color: 'var(--brand)', marginBottom: '0.5rem', letterSpacing: '-0.02em' }}>
                <Counter target={val} suffix={suffix} />
              </div>
              <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.875rem', color: 'rgb(var(--text-muted))' }}>{label}</div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
