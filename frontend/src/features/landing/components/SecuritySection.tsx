import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';
import { SectionLabel } from './SectionLabel';

const DARKER_BG = 'rgb(var(--surface-page-alt))';

const ICONS = ['🔒', '🏢', '🔑', '📊', '🛡️', '⚡'];

export function SecuritySection() {
  const { t } = useTranslation('landing');
  const itemsData = t('security.items', { returnObjects: true }) as { title: string; body: string }[];
  const items = itemsData.map((item, idx) => ({ ...item, icon: ICONS[idx] ?? '🔒' }));

  return (
    <section style={{ padding: '5rem 2rem 7rem', background: DARKER_BG }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
            <SectionLabel>{t('security.label')}</SectionLabel>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em' }}>
              {t('security.headline')}
            </h2>
          </div>
        </Reveal>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' }}>
          {items.map(({ icon, title, body }, i) => (
            <Reveal key={title} delay={i * 60}>
              <div style={{ padding: '1.75rem', borderRadius: 16, background: 'rgb(var(--surface-card) / 0.5)', border: '1px solid rgb(var(--brand-rgb) / 0.1)', height: '100%' }}>
                <div style={{ fontSize: '1.5rem', marginBottom: '0.875rem' }}>{icon}</div>
                <h4 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1rem', color: 'rgb(var(--text-primary))', marginBottom: '0.5rem' }}>{title}</h4>
                <p style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', color: 'rgb(var(--text-muted))', lineHeight: 1.7, margin: 0 }}>{body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
