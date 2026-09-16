import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { ConsentControls } from './components/ConsentControls';
import { Seo } from '../../seo/Seo';
import { BRAND } from '../../i18n';

const PAGE_BG = 'var(--color-mkt-canvas)';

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

  // Fixed order, because an Impressum is read as a block rather than scanned.
  const imprintRows: { label: string; value: string }[] = [
    'entity',
    'legalForm',
    'address',
    'email',
    'phone',
    'registerCourt',
    'registerNumber',
    'vatId',
    'managingDirectors',
    'editorialResponsible',
  ].map((key) => ({
    label: t(`privacy.imprint.labels.${key}`),
    value: t(`privacy.imprint.values.${key}`),
  }));

  const headingStyle: React.CSSProperties = {
    fontFamily: 'var(--font-sans)',
    fontSize: '1.25rem',
    fontWeight: 700,
    color: 'var(--color-mkt-ink)',
    margin: '2.5rem 0 0.85rem',
  };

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
      <Seo route="/privacy" />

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
            {t('privacy.title')}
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
                    <td style={{ ...cellStyle, color: 'var(--color-mkt-ink)', whiteSpace: 'nowrap' }}>{row.name}</td>
                    <td style={cellStyle}>{row.purpose}</td>
                    <td style={cellStyle}>{row.location}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
      </section>

      {/* Provider identification (§5 TMG / §18 MStV). Rendered from the values in
          landing.json; a field left blank there is simply not shown, so the page
          stays honest while the entity details are still being filled in. */}
      <section style={{ padding: '0 2rem 2rem', maxWidth: 780, margin: '0 auto' }}>
        <Reveal>
          <h2 style={headingStyle}>{t('privacy.imprint.heading')}</h2>
          <p style={bodyStyle}>{t('privacy.imprint.intro')}</p>
          <dl style={{ margin: '1.25rem 0 0', display: 'grid', gap: '0.5rem' }}>
            {imprintRows
              .filter((row) => row.value.trim().length > 0)
              .map((row) => (
                <div key={row.label} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <dt style={{ ...bodyStyle, margin: 0, minWidth: '11rem', color: 'var(--color-mkt-ink)' }}>
                    {row.label}
                  </dt>
                  <dd style={{ ...bodyStyle, margin: 0 }}>{row.value}</dd>
                </div>
              ))}
          </dl>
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
