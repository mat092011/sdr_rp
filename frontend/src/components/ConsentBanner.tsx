import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../contexts/LocaleContext';
import { localePath } from '../i18n/routing';
import {
  consentStatus,
  onAnalyticsReady,
  setConsent,
  type ConsentStatus,
} from '../lib/analytics';

/**
 * Asks once whether analytics may store anything on this device.
 *
 * Declining is not a dead end: PostHog runs in cookieless mode until consent is
 * granted, so the visit is still counted without a cookie or a durable id. That
 * is why this is a strip at the bottom rather than a modal over the page — there
 * is nothing to extract, so there is no reason to block anyone.
 *
 * Colours come from the theme's custom properties rather than Tailwind palette
 * classes. DemoBanner does the opposite (`bg-amber-50`, `text-amber-800`) and is
 * one of the 258 literals the redesign has to unpick; new chrome should not join
 * that pile, and this way it reads correctly in both themes on the first try.
 */
export function ConsentBanner() {
  const { t } = useTranslation('common');
  const { language } = useLocale();
  const [status, setStatus] = useState<ConsentStatus | null>(null);

  // Read once the SDK is there, not merely after mount: it now arrives in its own
  // chunk, so on a cold visit this component mounts before any client exists. A
  // one-shot read would see null, and the banner would never appear for exactly
  // the visitors who have not answered yet. During the build-time prerender
  // nothing ever fires, which is what keeps the banner out of the static HTML.
  useEffect(() => onAnalyticsReady(() => setStatus(consentStatus())), []);

  if (status !== 'pending') return null;

  const choose = (granted: boolean) => {
    setConsent(granted);
    setStatus(granted ? 'granted' : 'denied');
  };

  const buttonBase: React.CSSProperties = {
    fontFamily: 'var(--font-display)',
    fontSize: '0.875rem',
    fontWeight: 600,
    padding: '0.55rem 1.1rem',
    borderRadius: 10,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  };

  return (
    <div
      role="region"
      aria-label={t('consent.label')}
      style={{
        position: 'fixed',
        left: '1rem',
        right: '1rem',
        bottom: '1rem',
        zIndex: 120,
        maxWidth: 720,
        margin: '0 auto',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '1rem',
        padding: '1rem 1.25rem',
        borderRadius: 14,
        border: '1px solid rgb(var(--brand-rgb) / 0.2)',
        background: 'rgb(var(--surface-card) / 0.92)',
        backdropFilter: 'blur(var(--blur-card))',
        boxShadow: '0 12px 40px rgb(0 0 0 / 0.28)',
      }}
    >
      <p
        style={{
          flex: '1 1 320px',
          margin: 0,
          fontFamily: 'var(--font-display)',
          fontSize: '0.875rem',
          lineHeight: 1.6,
          color: 'rgb(var(--text-secondary))',
        }}
      >
        {t('consent.message')}{' '}
        <Link
          to={localePath(language, '/privacy')}
          style={{ color: 'rgb(var(--brand-text))', textDecoration: 'underline' }}
        >
          {t('consent.learnMore')}
        </Link>
      </p>

      <div style={{ display: 'flex', gap: '0.6rem', marginLeft: 'auto' }}>
        <button
          type="button"
          onClick={() => choose(false)}
          style={{
            ...buttonBase,
            border: '1px solid rgb(var(--brand-rgb) / 0.25)',
            background: 'transparent',
            color: 'rgb(var(--text-muted))',
          }}
        >
          {t('consent.decline')}
        </button>
        <button
          type="button"
          onClick={() => choose(true)}
          style={{
            ...buttonBase,
            border: '1px solid transparent',
            // The action gradient, not the logo's: white on the logo sweep's light end is 2.34:1.
            background: 'var(--action-gradient)',
            // `white`, not a token: this sits on the action gradient, and it is the
            // same answer the shared Button's `primary` variant gives with `text-white`.
            color: 'white',
          }}
        >
          {t('consent.accept')}
        </button>
      </div>
    </div>
  );
}
