import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';
import { useLocale } from '../../../contexts/LocaleContext';
import { localePath } from '../../../i18n/routing';

/**
 * Legal links and nothing else.
 *
 * `PublicFooter` carries product navigation, which on this page would compete with
 * the single call to action the whole page exists to serve. The obligations still
 * have to be met, so the links stay: the privacy notice (which also carries the
 * provider identification) and the cookie notice.
 */
export function DemoFooter() {
  const { t } = useTranslation('demo');
  const { language } = useLocale();

  return (
    <footer
      style={{
        borderTop: '1px solid var(--color-mkt-hairline)',
        padding: '2rem 1.5rem',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '1rem',
        justifyContent: 'space-between',
        alignItems: 'center',
        maxWidth: 'var(--container-mkt)',
        margin: '0 auto',
        fontSize: '0.8rem',
        color: 'var(--color-mkt-pencil)',
      }}
    >
      <span>{t('footer.rights', { brand: BRAND, year: new Date().getFullYear() })}</span>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
        <Link to={localePath(language, '/privacy')} className="mkt-footer-link">
          {t('footer.privacy')}
        </Link>
        <Link to={localePath(language, '/cookies')} className="mkt-footer-link">
          {t('footer.cookies')}
        </Link>
      </span>
    </footer>
  );
}
