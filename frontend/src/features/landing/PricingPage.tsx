import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { PublicNav } from './PublicNav';

const DARK_BG = '#030b1a';
const DARKER_BG = '#020710';

function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }, { threshold: 0.08 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} className={className} style={{ opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateY(24px)', transition: `opacity 0.65s ease ${delay}ms, transform 0.65s ease ${delay}ms` }}>
      {children}
    </div>
  );
}

const CHECK = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#00d4ff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const CROSS = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(133,168,255,0.25)" strokeWidth="2" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

interface Plan {
  name: string;
  price: string;
  period?: string;
  description: string;
  badge?: string;
  highlight?: boolean;
  cta: string;
  features: Array<{ label: string; included: boolean; note?: string }>;
}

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
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) navigate('/generate', { replace: true });
  }, [user, navigate]);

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
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.05rem', color: '#85a8ff', maxWidth: 520, margin: '0 auto 0.75rem', lineHeight: 1.7 }}>
            All plans include a 14-day free trial. No credit card required.
          </p>
        </Reveal>
      </section>

      {/* ── Plans ── */}
      <section style={{ padding: '0 2rem 6rem', maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
          {PLANS.map((plan, i) => (
            <Reveal key={plan.name} delay={i * 80}>
              <div style={{
                borderRadius: 20,
                background: plan.highlight
                  ? 'linear-gradient(160deg, rgba(0,51,230,0.22) 0%, rgba(0,180,255,0.08) 100%)'
                  : 'rgba(8,16,48,0.55)',
                border: plan.highlight
                  ? '1px solid rgba(0,100,255,0.5)'
                  : '1px solid rgba(77,120,255,0.12)',
                padding: '2rem',
                position: 'relative',
                boxShadow: plan.highlight ? '0 0 60px rgba(0,51,230,0.18)' : 'none',
              }}>
                {plan.badge && (
                  <div style={{
                    position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)',
                    background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                    color: 'white', fontSize: '0.72rem', fontFamily: 'Outfit, sans-serif',
                    fontWeight: 600, padding: '0.25rem 0.9rem', borderRadius: 999,
                    letterSpacing: '0.06em', textTransform: 'uppercase',
                    boxShadow: '0 0 20px rgba(0,51,230,0.4)',
                    whiteSpace: 'nowrap',
                  }}>
                    {plan.badge}
                  </div>
                )}

                <div style={{ marginBottom: '1.5rem' }}>
                  <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.1rem', color: '#f0f4ff', marginBottom: '0.4rem' }}>
                    {plan.name}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginBottom: '0.75rem' }}>
                    <span style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '2.75rem', color: '#f0f4ff', letterSpacing: '-0.03em' }}>
                      {plan.price}
                    </span>
                    {plan.period && (
                      <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: '#85a8ff' }}>{plan.period}</span>
                    )}
                  </div>
                  <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.85rem', color: '#85a8ff', lineHeight: 1.6, margin: 0 }}>
                    {plan.description}
                  </p>
                </div>

                <button
                  onClick={() => navigate('/login')}
                  style={{
                    width: '100%', padding: '0.75rem', borderRadius: 11,
                    fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '0.9rem',
                    cursor: 'pointer', marginBottom: '1.75rem',
                    border: 'none', transition: 'all 0.2s ease',
                    background: plan.highlight
                      ? 'linear-gradient(135deg, #0033e6, #0066ff)'
                      : 'rgba(77,120,255,0.1)',
                    color: plan.highlight ? 'white' : '#85a8ff',
                    boxShadow: plan.highlight ? '0 0 30px rgba(0,51,230,0.35)' : 'none',
                    outline: plan.highlight ? 'none' : '1px solid rgba(77,120,255,0.2)',
                  }}
                  onMouseEnter={e => {
                    const el = e.currentTarget as HTMLElement;
                    el.style.transform = 'translateY(-2px)';
                    if (plan.highlight) el.style.boxShadow = '0 0 50px rgba(0,51,230,0.5)';
                    else { el.style.background = 'rgba(77,120,255,0.18)'; el.style.color = '#f0f4ff'; }
                  }}
                  onMouseLeave={e => {
                    const el = e.currentTarget as HTMLElement;
                    el.style.transform = 'none';
                    if (plan.highlight) el.style.boxShadow = '0 0 30px rgba(0,51,230,0.35)';
                    else { el.style.background = 'rgba(77,120,255,0.1)'; el.style.color = '#85a8ff'; }
                  }}
                >
                  {plan.cta}
                </button>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {plan.features.map(f => (
                    <div key={f.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ flexShrink: 0 }}>{f.included ? CHECK : CROSS}</span>
                      <span style={{
                        fontFamily: 'Outfit, sans-serif', fontSize: '0.85rem',
                        color: f.included ? '#b9cdff' : 'rgba(133,168,255,0.3)',
                      }}>
                        {f.label}
                        {f.note && <span style={{ color: 'rgba(133,168,255,0.45)', fontSize: '0.78rem', marginLeft: 6 }}>({f.note})</span>}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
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
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1rem', color: '#85a8ff', marginBottom: '2rem' }}>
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

function FAQItem({ q, a, delay }: { q: string; a: string; delay: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Reveal delay={delay}>
      <div
        style={{ background: DARK_BG, cursor: 'pointer', transition: 'background 0.2s' }}
        onClick={() => setOpen(v => !v)}
        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(8,20,60,0.9)')}
        onMouseLeave={e => (e.currentTarget.style.background = DARK_BG)}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem 1.5rem', gap: 16 }}>
          <span style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '0.95rem', color: '#f0f4ff' }}>{q}</span>
          <span style={{ color: '#4d78ff', fontSize: '1.25rem', flexShrink: 0, transform: open ? 'rotate(45deg)' : 'none', transition: 'transform 0.2s', lineHeight: 1 }}>+</span>
        </div>
        {open && (
          <div style={{ padding: '0 1.5rem 1.25rem' }}>
            <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.875rem', color: '#85a8ff', lineHeight: 1.75, margin: 0 }}>{a}</p>
          </div>
        )}
      </div>
    </Reveal>
  );
}

export function PublicFooter() {
  const navigate = useNavigate();
  return (
    <footer style={{ borderTop: '1px solid rgba(77,120,255,0.08)', padding: '2.5rem 2rem', background: '#020710' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div onClick={() => navigate('/')} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
          <div style={{ width: 24, height: 24, borderRadius: 7, background: 'linear-gradient(135deg, #0033e6, #00b4ff)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <circle cx="12" cy="12" r="2" /><circle cx="4" cy="6" r="2" /><circle cx="20" cy="6" r="2" />
              <circle cx="4" cy="18" r="2" /><circle cx="20" cy="18" r="2" />
              <line x1="6" y1="6" x2="10" y2="11" /><line x1="18" y1="6" x2="14" y2="11" />
              <line x1="6" y1="18" x2="10" y2="13" /><line x1="18" y1="18" x2="14" y2="13" />
            </svg>
          </div>
          <span style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.9rem', color: 'rgba(240,244,255,0.5)' }}>
            neurobound.tech
          </span>
        </div>
        <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'rgba(133,168,255,0.3)' }}>
          © 2026 Neurobound. All rights reserved.
        </span>
      </div>
    </footer>
  );
}
