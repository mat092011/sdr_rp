import { useTranslation } from 'react-i18next';
import { LogoMarquee } from './LogoMarquee';

const DARKER_BG = 'rgb(var(--surface-page-alt))';

export function TrustedBySection() {
  const { t } = useTranslation('landing');
  return (
    <section style={{
      background: DARKER_BG,
      padding: '3rem 0',
      borderTop: '1px solid rgb(var(--brand-rgb) / 0.08)',
      borderBottom: '1px solid rgb(var(--brand-rgb) / 0.08)',
      overflow: 'hidden',
    }}>
      <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
        <span style={{
          fontFamily: 'var(--font-display)', fontSize: '0.75rem',
          color: 'rgb(var(--text-muted) / 0.5)', letterSpacing: '0.16em', textTransform: 'uppercase',
        }}>
          {t('trustedBy')}
        </span>
      </div>
      <LogoMarquee />
    </section>
  );
}
