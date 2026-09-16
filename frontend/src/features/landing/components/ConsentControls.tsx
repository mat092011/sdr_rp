import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { consentStatus, setConsent, type ConsentStatus } from '../../../lib/analytics';

/**
 * Lets someone see and change the analytics choice they made in the banner —
 * the banner only appears while the choice is still open, so without this there
 * would be no way back. Withdrawing has to be as easy as granting.
 *
 * Lives in its own file because both /privacy and /cookies render it, and the
 * cookie page is where a visitor looks for it first.
 */
export function ConsentControls() {
  const { t } = useTranslation('common');
  const [status, setStatus] = useState<ConsentStatus | null>(null);

  useEffect(() => {
    setStatus(consentStatus());
  }, []);

  const statusText =
    status === 'granted'
      ? t('consent.statusGranted')
      : status === 'denied'
        ? t('consent.statusDenied')
        : status === 'pending'
          ? t('consent.statusPending')
          : t('consent.statusUnavailable');

  const choose = (granted: boolean) => {
    setConsent(granted);
    setStatus(granted ? 'granted' : 'denied');
  };

  const button: React.CSSProperties = {
    fontFamily: 'var(--font-sans)',
    fontSize: '0.875rem',
    fontWeight: 600,
    padding: '0.55rem 1.1rem',
    borderRadius: 10,
    cursor: 'pointer',
    border: '1px solid var(--color-mkt-hairline)',
    background: 'transparent',
    color: 'var(--color-mkt-ink)',
  };

  return (
    <div
      style={{
        padding: '1.5rem',
        borderRadius: 14,
        border: '1px solid var(--color-mkt-hairline)',
        background: 'var(--color-mkt-card)',
      }}
    >
      <h2
        style={{
          fontFamily: 'var(--font-sans)',
          fontSize: '1.25rem',
          fontWeight: 700,
          color: 'var(--color-mkt-ink)',
          margin: '0 0 0.75rem',
        }}
      >
        {t('consent.settingsTitle')}
      </h2>
      <p
        style={{
          fontFamily: 'var(--font-sans)',
          fontSize: '0.95rem',
          lineHeight: 1.7,
          color: 'var(--color-mkt-pencil)',
          margin: '0 0 1.25rem',
        }}
      >
        {statusText}
      </p>
      {/* No analytics in this environment means there is no choice to offer. */}
      {status !== null && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
          <button type="button" onClick={() => choose(true)} disabled={status === 'granted'} style={{ ...button, opacity: status === 'granted' ? 0.45 : 1 }}>
            {t('consent.accept')}
          </button>
          <button type="button" onClick={() => choose(false)} disabled={status === 'denied'} style={{ ...button, opacity: status === 'denied' ? 0.45 : 1 }}>
            {t('consent.decline')}
          </button>
        </div>
      )}
    </div>
  );
}
