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
    <section style={{ padding: 'var(--section-pad) 1.5rem', maxWidth: 'var(--container)', margin: '0 auto' }}>
      <div className="lp-stats-grid">
        {stats.map(({ val, suffix, label }, i) => (
          <Reveal key={label} delay={i * 110} className="lp-stat">
            <div style={{ textAlign: 'center', padding: '0.75rem 1.25rem' }}>
              <div style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 'clamp(2.4rem, 5vw, 3.4rem)',
                fontWeight: 400, color: 'var(--brand)', marginBottom: '0.4rem',
                letterSpacing: '-0.02em', lineHeight: 1,
              }}>
                <Counter target={val} suffix={suffix} />
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '0.9rem', color: 'rgb(var(--text-muted))' }}>{label}</div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
