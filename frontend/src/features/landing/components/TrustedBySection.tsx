import { useTranslation } from 'react-i18next';

const DARKER_BG = 'rgb(var(--surface-page-alt))';

export function TrustedBySection() {
  const { t } = useTranslation('landing');
  return (
    <section style={{ background: DARKER_BG, padding: '2.5rem 0', borderTop: '1px solid rgb(var(--brand-rgb) / 0.08)', borderBottom: '1px solid rgb(var(--brand-rgb) / 0.08)', overflow: 'hidden' }}>
      <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
        <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgb(var(--text-muted) / 0.45)', letterSpacing: '0.15em', textTransform: 'uppercase' }}>
          {t('trustedBy')}
        </span>
      </div>
      <div style={{ display: 'flex', gap: '4rem', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', padding: '0 2rem' }}>
        {['Meridian AI', 'Stackline', 'Vaultex', 'Orbis Labs', 'Crescent IO', 'Nexlayer'].map(name => (
          <span key={name} style={{
            fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.05rem',
            color: 'rgb(var(--text-muted) / 0.28)',
            letterSpacing: '-0.01em',
            transition: 'color 0.2s',
          }}
            onMouseEnter={e => (e.currentTarget.style.color = 'rgb(var(--text-muted) / 0.6)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgb(var(--text-muted) / 0.28)')}
          >
            {name}
          </span>
        ))}
      </div>
    </section>
  );
}
