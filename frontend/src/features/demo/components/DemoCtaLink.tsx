import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';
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
  /**
   * The short label (`common:actions.tryFree`) instead of the full
   * "Start testing Neurobound". Only the header uses it: the bar is 64px with the
   * nav links and the language switcher already in it, and the full string wraps
   * the first time a German visitor narrows the window.
   */
  short?: boolean;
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
 * The label comes from the `demo` namespace rather than `landing`, so the string
 * the brief pins ("Neurobound jetzt testen" / "Start testing Neurobound") has one
 * definition and the page it leads to cannot drift from the button that sends
 * people there.
 */
export function DemoCtaLink({
  source,
  short = false,
  variant = 'primary',
  className = '',
  onClick,
}: Props) {
  const { t } = useTranslation(['demo', 'common']);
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
      {short ? t('common:actions.tryFree') : t('demo:hero.cta', { brand: BRAND })}
    </Link>
  );
}
