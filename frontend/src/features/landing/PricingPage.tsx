import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { PricingCard } from './components/PricingCard';
import { FAQItem } from './components/FAQItem';
import type { Plan } from './components/PricingCard';

// Re-export PublicFooter for any existing imports
export { PublicFooter } from './components/PublicFooter';

const DARK_BG = '#030b1a';
const DARKER_BG = '#020710';

export function PricingPage() {
  const { t } = useTranslation('landing');
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const PLANS: Plan[] = [
    {
      name: t('pricing.plans.starter.name'),
      price: t('pricing.plans.starter.price'),
      period: t('pricing.plans.starter.period'),
      description: t('pricing.plans.starter.description'),
      cta: t('pricing.plans.starter.cta'),
      features: [
        { label: t('pricing.features.users5'), included: true },
        { label: t('pricing.features.emails500'), included: true },
        { label: t('pricing.features.research200'), included: true },
        { label: t('pricing.features.calls50'), included: true },
        { label: t('pricing.features.frameworkLibrary'), included: true },
        { label: t('pricing.features.signalScoring'), included: true },
        { label: t('pricing.features.coachingReports'), included: true },
        { label: t('pricing.features.byoKey'), included: false },
        { label: t('pricing.features.customProvider'), included: false },
        { label: t('pricing.features.usageDashboard'), included: false },
        { label: t('pricing.features.prioritySupport'), included: false },
        { label: t('pricing.features.ssoSaml'), included: false },
      ],
    },
    {
      name: t('pricing.plans.pro.name'),
      price: t('pricing.plans.pro.price'),
      period: t('pricing.plans.pro.period'),
      description: t('pricing.plans.pro.description'),
      badge: t('pricing.plans.pro.badge'),
      highlight: true,
      cta: t('pricing.plans.pro.cta'),
      features: [
        { label: t('pricing.features.users20'), included: true },
        { label: t('pricing.features.emailsUnlimited'), included: true },
        { label: t('pricing.features.researchUnlimited'), included: true },
        { label: t('pricing.features.callsUnlimited'), included: true },
        { label: t('pricing.features.frameworkLibrary'), included: true },
        { label: t('pricing.features.signalScoring'), included: true },
        { label: t('pricing.features.coachingReports'), included: true },
        { label: t('pricing.features.byoKey'), included: true },
        { label: t('pricing.features.customProvider'), included: true, note: t('pricing.plans.pro.providerNote') },
        { label: t('pricing.features.usageDashboard'), included: true },
        { label: t('pricing.features.prioritySupport'), included: true },
        { label: t('pricing.features.ssoSaml'), included: false },
      ],
    },
    {
      name: t('pricing.plans.enterprise.name'),
      price: t('pricing.plans.enterprise.price'),
      description: t('pricing.plans.enterprise.description'),
      cta: t('pricing.plans.enterprise.cta'),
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
    },
  ];

  const FAQS = t('pricing.faqs', { returnObjects: true }) as { q: string; a: string }[];

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh' }}>

      {/* ── Hero ── */}
      <section style={{ paddingTop: 130, paddingBottom: '4rem', textAlign: 'center', padding: '130px 2rem 4rem' }}>
        <Reveal>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '0.35rem 1rem', borderRadius: 999,
            background: 'rgba(0,51,230,0.1)', border: '1px solid rgba(0,51,230,0.25)',
            marginBottom: '1.5rem',
          }}>
            <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.78rem', color: '#85a8ff', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              {t('pricing.label')}
            </span>
          </div>
          <h1 style={{
            fontFamily: 'Outfit, sans-serif',
            fontWeight: 800,
            fontSize: 'clamp(2.5rem, 6vw, 4rem)',
            color: '#f0f4ff',
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
            marginBottom: '1rem',
          }}>
            {t('pricing.headlineLine1')}<br />
            <span style={{ background: 'linear-gradient(135deg, var(--brand), #00d4ff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {t('pricing.headlineLine2')}
            </span>
          </h1>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.05rem', color: '#b0c8ff', maxWidth: 520, margin: '0 auto 0.75rem', lineHeight: 1.7 }}>
            {t('pricing.subtitle')}
          </p>
        </Reveal>
      </section>

      {/* ── Plans ── */}
      <section style={{ padding: '0 2rem 6rem', maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
          {PLANS.map((plan, i) => (
            <PricingCard
              key={plan.name}
              plan={plan}
              delay={i * 80}
              onCtaClick={() => navigate('/login')}
            />
          ))}
        </div>
      </section>

      {/* ── FAQ ── */}
      <section style={{ padding: '4rem 2rem 7rem', background: DARKER_BG }}>
        <div style={{ maxWidth: 740, margin: '0 auto' }}>
          <Reveal>
            <h2 style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 700,
              fontSize: 'clamp(1.75rem, 4vw, 2.5rem)',
              color: '#f0f4ff', letterSpacing: '-0.025em',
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
          <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 3rem)', color: '#f0f4ff', letterSpacing: '-0.025em', marginBottom: '1rem' }}>
            {t('pricing.ctaTitle')}
          </h2>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1rem', color: '#b0c8ff', marginBottom: '2rem' }}>
            {t('pricing.ctaSubtitle')}
          </p>
          <button
            onClick={() => navigate('/login')}
            style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
              padding: '0.9rem 2.5rem', borderRadius: 12,
              background: 'linear-gradient(135deg, #0033e6, #0066ff)',
              color: 'white', border: 'none', cursor: 'pointer',
              boxShadow: '0 0 40px rgba(0,51,230,0.4)',
              transition: 'all 0.25s ease',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 60px rgba(0,51,230,0.6)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'none'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 40px rgba(0,51,230,0.4)'; }}
          >
            {t('pricing.ctaButton')}
          </button>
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
