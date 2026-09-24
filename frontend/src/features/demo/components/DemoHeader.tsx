import { Link } from 'react-router-dom';
import { LogoMark } from '../../../components/layout/logo';
import { LanguageSwitcher } from '../../../components/LanguageSwitcher';
import { useLocale } from '../../../contexts/LocaleContext';
import { localePath } from '../../../i18n/routing';

/**
 * Logo and language, no navigation.
 *
 * The shared `MarketingHeader` carries links to Platform, Pricing and Contact plus
 * a CTA of its own; on this page that is four competing exits from the one action
 * the page exists for. The language switcher stays because the page is translated
 * and a visitor on the wrong one has no other way across.
 */
export function DemoHeader() {
  const { language } = useLocale();

  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        padding: '0.75rem 1.5rem 1rem',
        maxWidth: 'var(--container-mkt)',
        margin: '0 auto',
        width: '100%',
      }}
    >
      <Link
        to={localePath(language, '/')}
        style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', textDecoration: 'none' }}
      >
        <span
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            background: 'var(--color-mkt-action)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <LogoMark size={14} />
        </span>
        <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-mkt-ink)' }}>
          neurobound
        </span>
      </Link>

      <LanguageSwitcher variant="inline" />
    </header>
  );
}
