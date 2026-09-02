import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { LandingCTA } from './components/LandingCTA';
import { PricingCard } from './components/PricingCard';
import { ApplyForm } from './components/ApplyForm';
import { FAQItem } from './components/FAQItem';
import { Seo } from '../../seo/Seo';
import type { Plan } from './components/PricingCard';

// Re-export PublicFooter for any existing imports
export { PublicFooter } from './components/PublicFooter';

const DARK_BG = 'rgb(var(--surface-page))';
const DARKER_BG = 'rgb(var(--surface-page-alt))';

/** Both CTAs lead to the form on this page rather than to a checkout that does not exist. */
function scrollToApply() {
  document.getElementById('apply')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function PricingPage() {
  const { t } = useTranslation('landing');

  useEffect(() => { window.scrollTo(0, 0); }, []);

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
      { label: t('pricing.features.byoKey'), included: true },
      { label: t('pricing.features.customProvider'), included: true },
      { label: t('pricing.features.usageDashboard'), included: true },
      { label: t('pricing.features.dedicatedSla'), included: true },
      { label: t('pricing.features.ssoSaml'), included: true },
      { label: t('pricing.features.securityReview'), included: true },
      { label: t('pricing.features.onPrem'), included: true },
    ],
  };

  const FAQS = t('pricing.faqs', { returnObjects: true }) as { q: string; a: string }[];

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh' }}>
      <Seo route="/pricing" />

      {/* ── Hero ── */}
      <section style={{ paddingTop: 130, paddingBottom: '4rem', textAlign: 'center', padding: '130px 2rem 4rem' }}>
        <Reveal>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '0.35rem 1rem', borderRadius: 999,
            background: 'rgb(var(--brand-600-rgb) / 0.1)', border: '1px solid rgb(var(--brand-600-rgb) / 0.25)',
            marginBottom: '1.5rem',
          }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.78rem', color: 'rgb(var(--text-muted))', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              {t('pricing.label')}
            </span>
          </div>
          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 800,
            fontSize: 'clamp(2.5rem, 6vw, 4rem)',
            color: 'rgb(var(--text-primary))',
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            marginBottom: '1rem',
          }}>
            {t('pricing.headlineLine1')}<br />
            <span style={{ background: 'linear-gradient(135deg, var(--brand), rgb(var(--accent-cyan-rgb)))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {t('pricing.headlineLine2')}
            </span>
          </h1>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', color: 'rgb(var(--text-muted))', maxWidth: 520, margin: '0 auto 0.75rem', lineHeight: 1.7 }}>
            {t('pricing.subtitle')}
          </p>
        </Reveal>
      </section>

      {/* ── Plan ── */}
      <section style={{ padding: '0 2rem 5rem', maxWidth: 420, margin: '0 auto' }}>
        <PricingCard plan={PLAN} delay={0} onCtaClick={scrollToApply} />
      </section>

      {/* ── Apply ── */}
      <section id="apply" style={{ padding: '0 2rem 6rem', scrollMarginTop: 90 }}>
        <Reveal>
          <h2 style={{
            fontFamily: 'var(--font-display)', fontWeight: 700,
            fontSize: 'clamp(1.5rem, 3.5vw, 2.1rem)',
            color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em',
            marginBottom: '0.75rem', textAlign: 'center',
          }}>
            {t('apply.headline')}
          </h2>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '0.95rem', color: 'rgb(var(--text-muted))', textAlign: 'center', maxWidth: 480, margin: '0 auto 2.5rem', lineHeight: 1.7 }}>
            {t('apply.subtitle')}
          </p>
        </Reveal>
        <ApplyForm />
      </section>

      {/* ── FAQ ── */}
      <section style={{ padding: '4rem 2rem 7rem', background: DARKER_BG }}>
        <div style={{ maxWidth: 740, margin: '0 auto' }}>
          <Reveal>
            <h2 style={{
              fontFamily: 'var(--font-display)', fontWeight: 700,
              fontSize: 'clamp(1.75rem, 4vw, 2.5rem)',
              color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em',
              marginBottom: '3rem', textAlign: 'center',
            }}>
              {t('pricing.faqHeadline')}
            </h2>
          </Reveal>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'rgb(var(--brand-rgb) / 0.08)', borderRadius: 16, overflow: 'hidden', border: '1px solid rgb(var(--brand-rgb) / 0.1)' }}>
            {FAQS.map((faq, i) => (
              <FAQItem key={i} q={faq.q} a={faq.a} delay={i * 60} />
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section style={{ padding: '6rem 2rem', textAlign: 'center' }}>
        <Reveal>
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 3rem)', color: 'rgb(var(--text-primary))', letterSpacing: '-0.025em', marginBottom: '1rem' }}>
            {t('pricing.ctaTitle')}
          </h2>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', color: 'rgb(var(--text-muted))', marginBottom: '2rem' }}>
            {t('pricing.ctaSubtitle')}
          </p>
          <LandingCTA onClick={scrollToApply}>{t('pricing.ctaButton')}</LandingCTA>
        </Reveal>
      </section>

      <PublicFooter />

      <style>{`
        * { box-sizing: border-box; }
        html { scroll-behavior: smooth; }
      `}</style>
    </div>
  );
}
