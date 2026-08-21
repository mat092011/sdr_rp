import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { Seo } from '../../seo/Seo';
import { BRAND } from '../../i18n';
import { consentStatus, setConsent, type ConsentStatus } from '../../lib/analytics';

const PAGE_BG = 'rgb(var(--surface-page))';

interface Section {
  heading: string;
  body: string[];
}

interface Subprocessor {
  name: string;
  purpose: string;
  location: string;
}

/**
 * Lets someone see and change the analytics choice they made in the banner —
 * the banner only appears while the choice is still open, so without this there
 * would be no way back. Withdrawing has to be as easy as granting.
 */
function ConsentControls() {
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
    fontFamily: 'var(--font-display)',
    fontSize: '0.875rem',
    fontWeight: 600,
    padding: '0.55rem 1.1rem',
    borderRadius: 10,
    cursor: 'pointer',
    border: '1px solid rgb(var(--brand-rgb) / 0.25)',
    background: 'transparent',
    color: 'rgb(var(--text-primary))',
  };

  return (
    <div
      style={{
        padding: '1.5rem',
        borderRadius: 14,
        border: '1px solid rgb(var(--brand-rgb) / 0.15)',
        background: 'rgb(var(--surface-card) / 0.5)',
      }}
    >
      <h2
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '1.25rem',
          fontWeight: 700,
          color: 'rgb(var(--text-primary))',
          margin: '0 0 0.75rem',
        }}
      >
        {t('consent.settingsTitle')}
      </h2>
      <p
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '0.95rem',
          lineHeight: 1.7,
          color: 'rgb(var(--text-muted))',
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

/**
 * The privacy policy. Long-form prose rather than marketing copy, so it drops the
 * gradient headline treatment the other public pages use and reads as a document.
 */
export function PrivacyPage() {
  const { t } = useTranslation('landing');

  useEffect(() => { window.scrollTo(0, 0); }, []);

  // `brand` rides along with `returnObjects` so `{{brand}}` inside the array is
  // interpolated too — the same call shape HowItWorksSection uses for its steps.
  const sections = t('privacy.sections', { returnObjects: true, brand: BRAND }) as Section[];
  const rows = t('privacy.subprocessors.rows', { returnObjects: true }) as Subprocessor[];

  const headingStyle: React.CSSProperties = {
    fontFamily: 'var(--font-display)',
    fontSize: '1.25rem',
    fontWeight: 700,
    color: 'rgb(var(--text-primary))',
    margin: '2.5rem 0 0.85rem',
  };

  const bodyStyle: React.CSSProperties = {
    fontFamily: 'var(--font-display)',
    fontSize: '0.95rem',
    lineHeight: 1.8,
    color: 'rgb(var(--text-muted))',
    margin: '0 0 0.85rem',
  };

  const cellStyle: React.CSSProperties = {
    fontFamily: 'var(--font-display)',
    fontSize: '0.9rem',
    lineHeight: 1.6,
    color: 'rgb(var(--text-muted))',
    padding: '0.75rem 1rem',
    borderTop: '1px solid rgb(var(--brand-rgb) / 0.1)',
    textAlign: 'left',
    verticalAlign: 'top',
  };

  return (
    <div style={{ background: PAGE_BG, minHeight: '100vh' }}>
      <Seo route="/privacy" />

      <section style={{ padding: '130px 2rem 2rem', maxWidth: 780, margin: '0 auto' }}>
        <Reveal>
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 800,
              fontSize: 'clamp(2rem, 4.5vw, 3rem)',
              color: 'rgb(var(--text-primary))',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              margin: '0 0 0.75rem',
            }}
          >
            {t('privacy.title')}
          </h1>
          <p
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '0.8rem',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'rgb(var(--text-muted) / 0.6)',
              margin: '0 0 1.5rem',
            }}
          >
            {t('privacy.updated')}
          </p>
          <p style={{ ...bodyStyle, fontSize: '1.05rem' }}>{t('privacy.intro', { brand: BRAND })}</p>
        </Reveal>
      </section>

      <section style={{ padding: '0 2rem 2rem', maxWidth: 780, margin: '0 auto' }}>
        {sections.map((section) => (
          <Reveal key={section.heading}>
            <h2 style={headingStyle}>{section.heading}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} style={bodyStyle}>
                {paragraph}
              </p>
            ))}
          </Reveal>
        ))}

        <Reveal>
          <h2 style={headingStyle}>{t('privacy.subprocessors.heading')}</h2>
          <p style={bodyStyle}>{t('privacy.subprocessors.intro')}</p>
          {/* The table is the one element wide enough to push the page sideways on a
              phone, so it scrolls inside its own box rather than the document. */}
          <div style={{ overflowX: 'auto', margin: '1.25rem 0 0' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
              <thead>
                <tr>
                  {[
                    t('privacy.subprocessors.columnName'),
                    t('privacy.subprocessors.columnPurpose'),
                    t('privacy.subprocessors.columnLocation'),
                  ].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      style={{
                        ...cellStyle,
                        borderTop: 'none',
                        color: 'rgb(var(--text-primary))',
                        fontWeight: 600,
                        fontSize: '0.8rem',
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                      }}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.name}>
                    <td style={{ ...cellStyle, color: 'rgb(var(--text-primary))', whiteSpace: 'nowrap' }}>{row.name}</td>
                    <td style={cellStyle}>{row.purpose}</td>
                    <td style={cellStyle}>{row.location}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
      </section>

      <section style={{ padding: '2rem 2rem 5rem', maxWidth: 780, margin: '0 auto' }}>
        <Reveal>
          <ConsentControls />
        </Reveal>
      </section>

      <PublicFooter />
    </div>
  );
}
