import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';

const LogoMark = (
  <div style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--brand-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
      <circle cx="12" cy="12" r="2" /><circle cx="4" cy="6" r="2" /><circle cx="20" cy="6" r="2" />
      <circle cx="4" cy="18" r="2" /><circle cx="20" cy="18" r="2" />
      <line x1="6" y1="6" x2="10" y2="11" /><line x1="18" y1="6" x2="14" y2="11" />
      <line x1="6" y1="18" x2="10" y2="13" /><line x1="18" y1="18" x2="14" y2="13" />
    </svg>
  </div>
);

export function PublicFooter() {
  const { t } = useTranslation('landing');
  const navigate = useNavigate();

  const links = [
    { label: t('platform.label'), href: '/platform' },
    { label: t('pricing.label'), href: '/pricing' },
  ];

  return (
    <footer style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.1)', padding: '3.5rem 1.5rem 2.5rem', background: 'rgb(var(--surface-page-alt))' }}>
      <div className="lp-footer">
        {/* Brand zone */}
        <div style={{ maxWidth: 320 }}>
          <div onClick={() => navigate('/')} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: '0.85rem' }}>
            {LogoMark}
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1rem', color: 'rgb(var(--text-primary))' }}>
              neurobound
            </span>
          </div>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '0.875rem', color: 'rgb(var(--text-muted))', lineHeight: 1.6, margin: 0 }}>
            {t('footer.tagline', { brand: BRAND })}
          </p>
        </div>

        {/* Links zone */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '0.75rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgb(var(--text-muted) / 0.5)' }}>
            {t('footer.product')}
          </div>
          {links.map(({ label, href }) => (
            <button
              key={href}
              onClick={() => navigate(href)}
              style={{ textAlign: 'left', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'var(--font-display)', fontSize: '0.9rem', color: 'rgb(var(--text-muted))', transition: 'color 0.2s' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'rgb(var(--text-primary))')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgb(var(--text-muted))')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 'var(--container)', margin: '2.5rem auto 0', paddingTop: '1.5rem', borderTop: '1px solid rgb(var(--brand-rgb) / 0.08)' }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.8rem', color: 'rgb(var(--text-muted) / 0.5)' }}>
          {t('footer.copyright', { brand: BRAND })}
        </span>
      </div>
    </footer>
  );
}
