import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { ConsentControls } from './components/ConsentControls';
import { Seo } from '../../seo/Seo';
import { BRAND } from '../../i18n';

const PAGE_BG = 'var(--color-mkt-canvas)';

interface CookieRow {
  name: string;
  purpose: string;
  type: string;
  retention: string;
}

/**
 * What is actually stored on the visitor's device, enumerated rather than
 * described in general terms — a cookie notice is only useful if the list matches
 * the code. Every row here corresponds to something real: the Better Auth session
 * cookie, PostHog (consent-gated, and cookieless when declined), the two
 * localStorage preferences, and the demo page's per-visit attribution key.
 *
 * The consent control lives at the bottom because this is the page a visitor
 * reaches when they want to change their mind, and withdrawing has to be as easy
 * as granting.
 */
export function CookiesPage() {
  const { t } = useTranslation('landing');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const rows = t('cookies.rows', { returnObjects: true }) as CookieRow[];

  const bodyStyle: React.CSSProperties = {
    fontFamily: 'var(--font-sans)',
    fontSize: '0.95rem',
    lineHeight: 1.8,
    color: 'var(--color-mkt-pencil)',
    margin: '0 0 0.85rem',
  };

  const cellStyle: React.CSSProperties = {
    fontFamily: 'var(--font-sans)',
    fontSize: '0.9rem',
    lineHeight: 1.6,
    color: 'var(--color-mkt-pencil)',
    padding: '0.75rem 1rem',
    borderTop: '1px solid var(--color-mkt-hairline)',
    textAlign: 'left',
    verticalAlign: 'top',
  };

  return (
    <div style={{ background: PAGE_BG, minHeight: '100vh' }}>
      <Seo route="/cookies" />

      <section style={{ padding: '130px 2rem 2rem', maxWidth: 780, margin: '0 auto' }}>
        <Reveal>
          <h1
            style={{
              fontFamily: 'var(--font-sans)',
              fontWeight: 800,
              fontSize: 'clamp(2rem, 4.5vw, 3rem)',
              color: 'var(--color-mkt-ink)',
              letterSpacing: '-0.03em',
              lineHeight: 1.15,
              margin: '0 0 0.75rem',
            }}
          >
            {t('cookies.title')}
          </h1>
          <p
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: '0.8rem',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--color-mkt-pencil)',
              margin: '0 0 1.5rem',
            }}
          >
            {t('cookies.updated')}
          </p>
          <p style={{ ...bodyStyle, fontSize: '1.05rem' }}>{t('cookies.intro', { brand: BRAND })}</p>
        </Reveal>
      </section>

      <section style={{ padding: '0 2rem 2rem', maxWidth: 780, margin: '0 auto' }}>
        <Reveal>
          {/* Wide enough to push the page sideways on a phone, so it scrolls inside
              its own box rather than the document — same treatment as the
              subprocessor table on /privacy. */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
              <thead>
                <tr>
                  {[
                    t('cookies.columnName'),
                    t('cookies.columnPurpose'),
                    t('cookies.columnType'),
                    t('cookies.columnRetention'),
                  ].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      style={{
                        ...cellStyle,
                        borderTop: 'none',
                        color: 'var(--color-mkt-ink)',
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
                    <td style={{ ...cellStyle, color: 'var(--color-mkt-ink)', whiteSpace: 'nowrap' }}>
                      {row.name}
                    </td>
                    <td style={cellStyle}>{row.purpose}</td>
                    <td style={cellStyle}>{row.type}</td>
                    <td style={{ ...cellStyle, whiteSpace: 'nowrap' }}>{row.retention}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ ...bodyStyle, margin: '1.25rem 0 0' }}>{t('cookies.note')}</p>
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
