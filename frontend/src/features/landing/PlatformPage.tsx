import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { LandingCTA } from './components/LandingCTA';
import { SectionLabel } from './components/SectionLabel';
import { FeatureRow } from './components/FeatureRow';
import { GenerateMock } from './components/GenerateMock';
import { ResearchMock } from './components/ResearchMock';
import { TrainMock } from './components/TrainMock';
import { AdminMock } from './components/AdminMock';
import { SecuritySection } from './components/SecuritySection';
import { MarketingGround } from './components/MarketingGround';
import { DemoCtaLink } from '../demo/components/DemoCtaLink';
import { Seo } from '../../seo/Seo';
import { BRAND } from '../../i18n';
import { localePath } from '../../i18n/routing';
import { useLocale } from '../../contexts/LocaleContext';

/**
 * The four tools, one row each.
 *
 * Ported to the `--mkt-*` layer 2026-09-06: the gradient headline (whose cyan half
 * measured 1.68:1 on this surface) is ink now, the same call the hero made, and
 * the page-scoped `<style>` block is gone — it set `box-sizing` globally from
 * inside one route and re-declared `@keyframes pulse`, both of which `index.css`
 * already owns.
 */

const ICON = {
  generate: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  ),
  research: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  train: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.62 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  ),
  admin: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
    </svg>
  ),
};

type RowKey = keyof typeof ICON;
const ROWS: RowKey[] = ['generate', 'research', 'train', 'admin'];
const MOCK: Record<RowKey, React.ReactNode> = {
  generate: <GenerateMock />,
  research: <ResearchMock />,
  train: <TrainMock />,
  admin: <AdminMock />,
};

export function PlatformPage() {
  const { t } = useTranslation('landing');
  const { language } = useLocale();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Every figure here has to be one this repository can be held to. Two were not,
  // and both were removed on 2026-09-06 rather than softened: "3× reply rate
  // improvement", which no measurement in this project produces, and "SOC 2
  // compliant architecture", which names an audit nobody has run — a certification
  // claim being the one kind of marketing copy that is a legal exposure and not
  // just an exaggeration. What replaced them is checkable from the source: four
  // tools (the four rows below) and AES-256-GCM, the algorithm
  // `gateway/src/services/encryption.ts` actually uses on stored provider keys.
  const pills = [
    { val: '< 10s', label: t('platform.pills.research') },
    { val: '4', label: t('platform.pills.tools') },
    { val: '100%', label: t('platform.pills.serverSide') },
    { val: 'AES-256', label: t('platform.pills.encryption') },
  ];

  return (
    <div className="mkt-page">
      <Seo route="/platform" />

      {/*
        The opening and the security grid stand on the contour field; the four
        feature rows and the closing CTA do not. Alternating is the point — a
        texture running the whole page stops being a texture and becomes the paper,
        and the two sections that get it are the two with the least on them: a
        headline over four pills, and a grid of cards with air between them. The
        rows in the middle are already dense with mock UI and have nothing to gain.
      */}
      <MarketingGround>
      <section className="mkt-section" style={{ textAlign: 'center', paddingBottom: '3.5rem' }}>
        <Reveal>
          <div className="mkt-wrap">
            <SectionLabel>{t('platform.label')}</SectionLabel>
            <h1 className="mkt-h1" style={{ marginBottom: '1.25rem' }}>
              {t('platform.headlineLine1')}
              <br />
              {t('platform.headlineLine2')}
            </h1>
            <p className="mkt-lead">{t('platform.subtitle', { brand: BRAND })}</p>
          </div>
        </Reveal>

        <Reveal delay={150}>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '2.5rem' }}>
            {pills.map(({ val, label }) => (
              <div
                key={label}
                style={{
                  padding: '0.5rem 1.1rem',
                  borderRadius: 999,
                  background: 'var(--color-mkt-card)',
                  border: '1px solid var(--color-mkt-hairline)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', color: 'var(--color-mkt-action)' }}>
                  {val}
                </span>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-mkt-pencil)' }}>{label}</span>
              </div>
            ))}
          </div>
        </Reveal>
      </section>
      </MarketingGround>

      <section
        className="mkt-section"
        style={{ paddingBlock: '0 var(--section-pad)', maxWidth: '73rem', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6rem' }}
      >
        {ROWS.map((key, i) => (
          <FeatureRow
            key={key}
            reverse={i % 2 === 1}
            label={t(`platform.rows.${key}.label`)}
            title={t(`platform.rows.${key}.title`)}
            subtitle={t(`platform.rows.${key}.subtitle`, { brand: BRAND })}
            caps={t(`platform.rows.${key}.caps`, { returnObjects: true }) as string[]}
            icon={ICON[key]}
            mockUI={MOCK[key]}
          />
        ))}
      </section>

      {/* `field="edges"` and not the default dip: the six cards are opaque and cover
          their own text, so nothing here needs the field thinned in the middle —
          it only has to stop at the two horizontal boundaries instead of being cut
          off by them. `tone="card"` because the wrapper paints the section colour
          now; a section keeping its own fill would hide the canvas behind it. */}
      <MarketingGround tone="card" field="edges">
        <SecuritySection />
      </MarketingGround>

      <section className="mkt-section" style={{ textAlign: 'center' }}>
        <Reveal>
          <h2 className="mkt-h2" style={{ marginBottom: '1rem' }}>{t('platform.ctaTitle')}</h2>
          <p className="mkt-lead" style={{ marginBottom: '2rem' }}>{t('platform.ctaSubtitle')}</p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            {/* The deepest explanation of the product on the site ends with the
                shortest way to go and use it. */}
            <DemoCtaLink source="platform" />
            <LandingCTA variant="secondary" to={localePath(language, '/contact')}>
              {t('platform.ctaStart')}
            </LandingCTA>
            <LandingCTA variant="secondary" to={localePath(language, '/pricing')}>
              {t('platform.ctaPricing')}
            </LandingCTA>
          </div>
        </Reveal>
      </section>

      <PublicFooter />
    </div>
  );
}
