import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';
import { useLocale } from '../../../contexts/LocaleContext';
import { localePath } from '../../../i18n/routing';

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
  const { language } = useLocale();

  // Real anchors, in the current locale: the footer is how crawlers discover the
  // other marketing pages, and a button carries no href to follow.
  const links = [
    { label: t('platform.label'), href: localePath(language, '/platform') },
    { label: t('pricing.label'), href: localePath(language, '/pricing') },
    { label: t('contact.label'), href: localePath(language, '/contact') },
  ];

  return (
    <footer style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.1)', padding: '3.5rem 1.5rem 2.5rem', background: 'rgb(var(--surface-page-alt))' }}>
      <div className="lp-footer">
        {/* Brand zone */}
        <div style={{ maxWidth: 320 }}>
          <Link
            to={localePath(language, '/')}
            style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '0.85rem', textDecoration: 'none' }}
          >
            {LogoMark}
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1rem', color: 'rgb(var(--text-primary))' }}>
              neurobound
            </span>
          </Link>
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
            <Link
              key={href}
              to={href}
              style={{ textAlign: 'left', padding: 0, fontFamily: 'var(--font-display)', fontSize: '0.9rem', color: 'rgb(var(--text-muted))', textDecoration: 'none', transition: 'color var(--dur-base)' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'rgb(var(--text-primary))')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgb(var(--text-muted))')}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 'var(--container)', margin: '2.5rem auto 0', paddingTop: '1.5rem', borderTop: '1px solid rgb(var(--brand-rgb) / 0.08)', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.8rem', color: 'rgb(var(--text-muted) / 0.5)' }}>
          {t('footer.copyright', { brand: BRAND })}
        </span>
        {/* Also where the consent banner sends people, and where the choice can be
            changed again — withdrawing has to be as easy as granting. */}
        <Link
          to={localePath(language, '/privacy')}
          style={{ fontFamily: 'var(--font-display)', fontSize: '0.8rem', color: 'rgb(var(--text-muted) / 0.5)', textDecoration: 'none' }}
        >
          {t('privacy.label')}
        </Link>
      </div>
    </footer>
  );
}
