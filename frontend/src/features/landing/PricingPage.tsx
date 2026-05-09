import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PublicNav } from './PublicNav';
import { PublicFooter } from './components/PublicFooter';
import { Reveal } from './components/Reveal';
import { PricingCard } from './components/PricingCard';
import { FAQItem } from './components/FAQItem';
import type { Plan } from './components/PricingCard';

// Re-export PublicFooter for any existing imports
export { PublicFooter } from './components/PublicFooter';

const DARK_BG = '#030b1a';
const DARKER_BG = '#020710';

const PLANS: Plan[] = [
  {
    name: 'Starter',
    price: '$79',
    period: '/mo',
    description: 'For small teams getting their first AI outbound workflows in place.',
    cta: 'Start Free Trial',
    features: [
      { label: 'Up to 5 users', included: true },
      { label: '500 emails generated/mo', included: true },
      { label: '200 prospect researches/mo', included: true },
      { label: '50 call simulations/mo', included: true },
      { label: 'Email framework library', included: true },
      { label: 'Signal scoring', included: true },
      { label: 'Post-call coaching reports', included: true },
      { label: 'Bring your own AI key', included: false },
      { label: 'Custom AI provider config', included: false },
      { label: 'Usage analytics dashboard', included: false },
      { label: 'Priority support', included: false },
      { label: 'SSO / SAML', included: false },
    ],
  },
  {
    name: 'Pro',
    price: '$249',
    period: '/mo',
    description: 'For growing sales teams that need unlimited volume and full AI control.',
    badge: 'Most popular',
    highlight: true,
    cta: 'Start Free Trial',
    features: [
      { label: 'Up to 20 users', included: true },
      { label: 'Unlimited emails generated', included: true },
      { label: 'Unlimited prospect research', included: true },
      { label: 'Unlimited call simulations', included: true },
      { label: 'Email framework library', included: true },
      { label: 'Signal scoring', included: true },
      { label: 'Post-call coaching reports', included: true },
      { label: 'Bring your own AI key', included: true },
      { label: 'Custom AI provider config', included: true, note: 'OpenAI, Gemini, Anthropic' },
      { label: 'Usage analytics dashboard', included: true },
      { label: 'Priority support', included: true },
      { label: 'SSO / SAML', included: false },
    ],
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    description: 'For organizations with complex requirements, compliance needs, or large teams.',
    cta: 'Talk to Sales',
    features: [
      { label: 'Unlimited users', included: true },
      { label: 'Unlimited everything', included: true },
      { label: 'Email framework library', included: true },
      { label: 'Signal scoring', included: true },
      { label: 'Post-call coaching reports', included: true },
      { label: 'Bring your own AI key', included: true },
      { label: 'Custom AI provider config', included: true },
      { label: 'Usage analytics dashboard', included: true },
      { label: 'Dedicated support + SLA', included: true },
      { label: 'SSO / SAML', included: true },
      { label: 'Custom security review', included: true },
      { label: 'On-prem deployment option', included: true },
    ],
  },
];

const FAQS = [
  { q: "What's included in the 14-day free trial?", a: "Full access to all Starter features — no credit card required. You get 3 email generations/day, 5 researches/day, and 2 call simulations/day during the trial period." },
  { q: 'Can I bring my own OpenAI or Anthropic key?', a: 'Yes — Pro and Enterprise plans let you configure your own AI provider keys. Your keys are encrypted at rest and never exposed to the browser.' },
  { q: 'How does multi-user billing work?', a: 'Plans are priced per workspace, not per seat. Starter covers 5 users, Pro covers 20. Enterprise pricing is scoped to your team size and usage patterns.' },
  { q: 'Can I switch plans mid-cycle?', a: 'Yes. Upgrades take effect immediately and are prorated. Downgrades apply at the next billing cycle.' },
  { q: 'Is my data isolated from other tenants?', a: 'Completely. Every workspace is isolated via row-level security in the database. Your data never touches another tenant\'s workspace.' },
];

export function PricingPage() {
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh' }}>
      <PublicNav />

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
              Pricing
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
            Scale your outbound.<br />
            <span style={{ background: 'linear-gradient(135deg, #4d78ff, #00d4ff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Not your headcount.
            </span>
          </h1>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.05rem', color: '#b0c8ff', maxWidth: 520, margin: '0 auto 0.75rem', lineHeight: 1.7 }}>
            All plans include a 14-day free trial. No credit card required.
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
              Common questions
            </h2>
          </Reveal>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'rgba(77,120,255,0.08)', borderRadius: 16, overflow: 'hidden', border: '1px solid rgba(77,120,255,0.1)' }}>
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
            Start your free trial today
          </h2>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1rem', color: '#b0c8ff', marginBottom: '2rem' }}>
            14 days. No card needed. Cancel whenever.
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
            Get started free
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
