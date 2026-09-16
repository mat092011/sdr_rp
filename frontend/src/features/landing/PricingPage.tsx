import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { LandingCTA } from './components/LandingCTA';
import { PricingCard } from './components/PricingCard';
import { ApplyForm } from './components/ApplyForm';
import { FAQItem } from './components/FAQItem';
import { MarketingGround } from './components/MarketingGround';
import { DemoCtaLink } from '../demo/components/DemoCtaLink';
import { Seo } from '../../seo/Seo';
import type { Plan } from './components/PricingCard';

// Re-export PublicFooter for any existing imports
export { PublicFooter } from './components/PublicFooter';

/** Both CTAs lead to the form on this page rather than to a checkout that does not exist. */
function scrollToApply() {
  document.getElementById('apply')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * One plan, no figure, and a form.
 *
 * Ported to the `--mkt-*` layer 2026-09-06 — gradient headline to ink, the two
 * dark background constants to the marketing canvas and card, and the page-scoped
 * `<style>` block deleted (`index.css` already sets both rules it declared, for
 * every route rather than for this one).
 */
export function PricingPage() {
  const { t } = useTranslation('landing');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // One plan, no figure: what a workspace costs is settled on the call, so the
  // card describes what is included and the form starts the conversation.
  const PLAN: Plan = {
    name: t('pricing.plans.enterprise.name'),
    description: t('pricing.plans.enterprise.description'),
    cta: t('pricing.plans.enterprise.cta'),
    highlight: true,
    features: [
      { label: t('pricing.features.usersUnlimited'), included: true },
      { label: t('pricing.features.everythingUnlimited'), included: true },
      { label: t('pricing.features.frameworkLibrary'), included: true },
      { label: t('pricing.features.signalScoring'), included: true },
      { label: t('pricing.features.coachingReports'), included: true },
      // "Bring your own AI key" and "Custom AI provider config" stood here until
      // 2026-09-06 and both promised a capability customers will not get: provider
      // keys are a platform decision per workspace, held and rotated on our side.
      // They were also the two lines a security-minded buyer would have anchored
      // on, so leaving them in meant the call would open with a correction.
      { label: t('pricing.features.usageDashboard'), included: true },
      { label: t('pricing.features.dedicatedSla'), included: true },
      { label: t('pricing.features.securityReview'), included: true },
      // "SSO / SAML" and "On-prem deployment option" stood here until 2026-09-06.
      // Neither exists: the only string matching /saml|sso/i in this repository was
      // the line that advertised it, and there is no self-hosted deployment path —
      // `gateway/src/lib/db.ts` reaches one Postgres over localhost. A feature list
      // is a contract a salesperson has to honour on the call this page books, and
      // these two were the items most likely to be the reason someone booked it.
    ],
  };

  const FAQS = t('pricing.faqs', { returnObjects: true }) as { q: string; a: string }[];

  return (
    <div className="mkt-page">
      <Seo route="/pricing" />

      {/* Same alternation as /platform: the opening and the one card-toned section
          stand on the contour field, everything between them on bare canvas. The
          plan card and the form are the two blocks a visitor reads word by word,
          and a texture behind either buys nothing. */}
      <MarketingGround>
      <section className="mkt-section" style={{ textAlign: 'center', paddingBottom: '3rem' }}>
        <Reveal>
          <div className="mkt-wrap">
            <div className="mkt-eyebrow">{t('pricing.label')}</div>
            <h1 className="mkt-h1" style={{ marginBottom: '1.25rem' }}>
              {t('pricing.headlineLine1')}
              <br />
              {t('pricing.headlineLine2')}
            </h1>
            <p className="mkt-lead">{t('pricing.subtitle')}</p>
          </div>
        </Reveal>
      </section>

      </MarketingGround>

      <section className="mkt-section" style={{ paddingBlock: '0 4rem', maxWidth: '28rem', margin: '0 auto' }}>
        <PricingCard plan={PLAN} delay={0} onCtaClick={scrollToApply} />
      </section>

      <section id="apply" className="mkt-section" style={{ paddingBlock: '0 var(--section-pad)', scrollMarginTop: '5.5rem' }}>
        <Reveal>
          <div className="mkt-wrap" style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h2 className="mkt-h2" style={{ fontSize: 'clamp(1.5rem, 3.5vw, 2.1rem)', marginBottom: '0.75rem' }}>
              {t('apply.headline')}
            </h2>
            <p style={{ fontSize: '0.95rem', color: 'var(--color-mkt-pencil)', lineHeight: 1.7, margin: 0 }}>
              {t('apply.subtitle')}
            </p>
          </div>
        </Reveal>
        <ApplyForm />
      </section>

      {/* `field="edges"` for the same reason the security grid uses it: the answers
          sit inside an opaque hairline-separated container, so the field never
          reaches a word and only needs its two horizontal boundaries softened. The
          section's own fill moved to the wrapper — kept here it would paint over
          the canvas behind it and the field would never appear. */}
      <MarketingGround tone="card" field="edges">
      <section className="mkt-section">
        <div style={{ maxWidth: '46rem', margin: '0 auto' }}>
          <Reveal>
            <h2 className="mkt-h2" style={{ marginBottom: '3rem', textAlign: 'center' }}>
              {t('pricing.faqHeadline')}
            </h2>
          </Reveal>

          {/* Hairline-separated rows rather than twelve bordered cards: the list is
              one object and the 1px gaps are the separation this system allows. */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
              background: 'var(--color-mkt-hairline)',
              borderRadius: 'var(--radius-mkt-container)',
              overflow: 'hidden',
              border: '1px solid var(--color-mkt-hairline)',
            }}
          >
            {(Array.isArray(FAQS) ? FAQS : []).map((faq, i) => (
              <FAQItem key={faq.q} q={faq.q} a={faq.a} delay={i * 60} />
            ))}
          </div>
        </div>
      </section>
      </MarketingGround>

      <section className="mkt-section" style={{ textAlign: 'center' }}>
        <Reveal>
          <h2 className="mkt-h2" style={{ marginBottom: '1rem' }}>{t('pricing.ctaTitle')}</h2>
          <p className="mkt-lead" style={{ marginBottom: '2rem' }}>{t('pricing.ctaSubtitle')}</p>
          {/* Someone reading the prices has the question "is it worth it", and the
              demo answers it better than a form does. The application form keeps
              its place beside it, demoted. */}
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <DemoCtaLink source="pricing" />
            <LandingCTA variant="secondary" onClick={scrollToApply}>
              {t('pricing.ctaButton')}
            </LandingCTA>
          </div>
        </Reveal>
      </section>

      <PublicFooter />
    </div>
  );
}
