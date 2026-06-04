import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';

export function PublicFooter() {
  const { t } = useTranslation('landing');
  const navigate = useNavigate();
  return (
    <footer style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.08)', padding: '2.5rem 2rem', background: 'rgb(var(--surface-page-alt))' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div onClick={() => navigate('/')} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
          <div style={{ width: 24, height: 24, borderRadius: 7, background: 'var(--brand-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <circle cx="12" cy="12" r="2" /><circle cx="4" cy="6" r="2" /><circle cx="20" cy="6" r="2" />
              <circle cx="4" cy="18" r="2" /><circle cx="20" cy="18" r="2" />
              <line x1="6" y1="6" x2="10" y2="11" /><line x1="18" y1="6" x2="14" y2="11" />
              <line x1="6" y1="18" x2="10" y2="13" /><line x1="18" y1="18" x2="14" y2="13" />
            </svg>
          </div>
          <span style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.9rem', color: 'rgba(240,244,255,0.5)' }}>
            neurobound.tech
          </span>
        </div>
        <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'rgb(var(--text-muted) / 0.3)' }}>
          {t('footer.copyright', { brand: BRAND })}
        </span>
      </div>
    </footer>
  );
}
