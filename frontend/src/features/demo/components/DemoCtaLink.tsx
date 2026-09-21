import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../../contexts/LocaleContext';
import { localePath } from '../../../i18n/routing';
import { capture } from '../../../lib/analytics';

/** Where on the marketing site the click came from. Closed, so the funnel groups cleanly. */
export type DemoCtaSource =
  | 'landing_hero'
  | 'landing_final'
  | 'header'
  | 'header_menu'
  | 'pricing'
  | 'platform';

interface Props {
  source: DemoCtaSource;
  variant?: 'primary' | 'ghost';
  className?: string;
  onClick?: () => void;
}

/**
 * The one way into the self-serve demo from anywhere on the marketing site.
 *
 * A `Link`, never a button with a navigate() — a crawler cannot follow an
 * onClick, and this is now the landing page's primary call to action.
 *
 * The label is `common:actions.tryFree` — "Try it free" — everywhere, including on
 * `/demo` itself, so the button and the page it leads to cannot drift. There used to
 * be two: a long `demo:hero.cta` ("Start testing Neurobound") and this short one, with
 * the header taking the short one because the long string wrapped a 64px bar. Naming
 * the product in a button the visitor clicked *from* a page about the product was the
 * weaker half of that pair, and dropping it retires the width problem with it.
 */
export function DemoCtaLink({
  source,
  variant = 'primary',
  className = '',
  onClick,
}: Props) {
  const { t } = useTranslation('common');
  const { language } = useLocale();

  return (
    <Link
      to={localePath(language, '/demo')}
      onClick={() => {
        // Closed-vocabulary properties only — this fires on a public page where
        // there is nothing personal to send, and it stays that way by not being
        // handed anything (see DENIED_PROP_KEYS in lib/analytics).
        capture('demo_referral_clicked', { source, locale: language });
        onClick?.();
      }}
      className={`mkt-btn ${variant === 'primary' ? 'mkt-btn-primary' : 'mkt-btn-ghost'} ${className}`.trim()}
    >
      {t('actions.tryFree')}
    </Link>
  );
}
