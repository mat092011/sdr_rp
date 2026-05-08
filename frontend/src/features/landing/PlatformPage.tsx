import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PublicNav } from './PublicNav';
import { PublicFooter } from './PricingPage';

const DARK_BG = 'var(--bg-base)';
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

function SectionLabel({ children }: { children: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem' }}>
      <span style={{ display: 'block', height: 1, width: 28, background: 'linear-gradient(to right, transparent, #0033e6)' }} />
      <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: '#0033e6', letterSpacing: '0.15em', textTransform: 'uppercase' }}>
        {children}
      </span>
      <span style={{ display: 'block', height: 1, width: 28, background: 'linear-gradient(to left, transparent, #0033e6)' }} />
    </div>
  );
}

function CapBadge({ children }: { children: string }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '0.3rem 0.75rem', borderRadius: 999,
      background: 'rgba(0,51,230,0.1)', border: '1px solid rgba(0,51,230,0.2)',
      fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-secondary)',
    }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#00d4ff', flexShrink: 0 }} />
      {children}
    </span>
  );
}

function FeatureRow({
  icon, label, title, subtitle, caps, mockUI, reverse = false, delay = 0,
}: {
  icon: React.ReactNode;
  label: string;
  title: string;
  subtitle: string;
  caps: string[];
  mockUI: React.ReactNode;
  reverse?: boolean;
  delay?: number;
}) {
  return (
    <Reveal delay={delay}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '3rem',
        alignItems: 'center',
        direction: reverse ? 'rtl' : 'ltr',
      }}>
        <div style={{ direction: 'ltr' }}>
          <div style={{
            width: 44, height: 44, borderRadius: 11,
            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 20px rgba(0,51,230,0.35)',
            marginBottom: '1.25rem',
          }}>
            {icon}
          </div>
          <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: '#4d78ff', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
            {label}
          </div>
          <h3 style={{
            fontFamily: 'Outfit, sans-serif', fontWeight: 700,
            fontSize: 'clamp(1.6rem, 3vw, 2.25rem)',
            color: 'var(--text-primary)', letterSpacing: '-0.025em', lineHeight: 1.15,
            marginBottom: '1rem',
          }}>
            {title}
          </h3>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.95rem', color: '#b0c8ff', lineHeight: 1.75, marginBottom: '1.5rem' }}>
            {subtitle}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {caps.map(c => <CapBadge key={c}>{c}</CapBadge>)}
          </div>
        </div>

        <div style={{ direction: 'ltr' }}>
          {mockUI}
        </div>
      </div>
    </Reveal>
  );
}

// ── Mock UIs ──────────────────────────────────────────────────────────────────

function GenerateMock() {
  return (
    <div style={{ borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'var(--bg-panel)', backdropFilter: 'blur(12px)', overflow: 'hidden', fontSize: '0.8rem' }}>
      <div style={{ borderBottom: '1px solid rgba(77,120,255,0.1)', padding: '0.75rem 1rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        {['SPIN', 'AIDA', 'PAS', 'STAR'].map((f, i) => (
          <span key={f} style={{ padding: '0.2rem 0.6rem', borderRadius: 6, background: i === 0 ? 'rgba(0,51,230,0.3)' : 'rgba(77,120,255,0.07)', color: i === 0 ? 'var(--text-secondary)' : 'rgba(133,168,255,0.4)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem' }}>
            {f}
          </span>
        ))}
      </div>
      <div style={{ padding: '1rem' }}>
        <div style={{ fontFamily: 'Outfit, sans-serif', color: 'rgba(133,168,255,0.4)', fontSize: '0.7rem', marginBottom: '0.5rem' }}>GENERATED EMAIL</div>
        <div style={{ fontFamily: 'Outfit, sans-serif', color: '#b9cdff', lineHeight: 1.65, fontSize: '0.82rem' }}>
          <p style={{ marginBottom: '0.5rem' }}>Hi Marcus,</p>
          <p style={{ marginBottom: '0.5rem' }}>Noticed Stackline just expanded into EU markets — congrats on the Series B. With a new region often comes an 3–4× increase in outbound volume needs.</p>
          <p style={{ marginBottom: '0.5rem' }}>We help sales teams like yours scale that volume without scaling headcount. Meridian AI went from 200 to 2,000 personalized emails/week in their first month.</p>
          <p>Worth a 15-minute conversation?</p>
        </div>
        <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(77,120,255,0.1)', display: 'flex', gap: 8 }}>
          <button style={{ padding: '0.35rem 0.75rem', borderRadius: 7, background: 'linear-gradient(135deg, #0033e6, #0066ff)', color: 'white', border: 'none', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>Copy</button>
          <button style={{ padding: '0.35rem 0.75rem', borderRadius: 7, background: 'rgba(77,120,255,0.08)', color: 'var(--text-secondary)', border: '1px solid rgba(77,120,255,0.15)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', cursor: 'pointer' }}>Regenerate</button>
        </div>
      </div>
    </div>
  );
}

function ResearchMock() {
  const signals = [
    { label: 'Series B — $42M raised', strength: 'high', ago: '3d ago' },
    { label: 'Hiring 12 SDRs in EU', strength: 'high', ago: '1w ago' },
    { label: 'Migrated to Snowflake', strength: 'med', ago: '2w ago' },
    { label: 'New VP Sales hired', strength: 'med', ago: '3w ago' },
    { label: 'Tech stack: Salesforce, Outreach', strength: 'low', ago: '1mo ago' },
  ];
  const colors: Record<string, string> = { high: '#00d4ff', med: '#f59e0b', low: '#6b7280' };
  return (
    <div style={{ borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'var(--bg-panel)', backdropFilter: 'blur(12px)', overflow: 'hidden' }}>
      <div style={{ padding: '0.875rem 1rem', borderBottom: '1px solid rgba(77,120,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>Stackline</div>
          <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: '#4d78ff' }}>stackline.com · 340 employees · SaaS</div>
        </div>
        <div style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: '0.7rem', color: '#00d4ff', background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 6, padding: '0.2rem 0.5rem' }}>
          HIGH SIGNAL
        </div>
      </div>
      <div style={{ padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {signals.map(s => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid rgba(77,120,255,0.06)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: colors[s.strength], flexShrink: 0, boxShadow: `0 0 6px ${colors[s.strength]}` }} />
              <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: '#b9cdff' }}>{s.label}</span>
            </div>
            <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgba(133,168,255,0.4)' }}>{s.ago}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TrainMock() {
  const messages = [
    { role: 'ai', text: "Thanks for reaching out. We're actually pretty happy with our current solution — what makes you think we'd need to switch?" },
    { role: 'user', text: "Totally fair. I'm not here to push a switch — just to understand if there's a gap. What's your current outbound volume per rep per week?" },
    { role: 'ai', text: "Maybe 80–100 emails. Takes up most of their morning." },
    { role: 'user', text: "That makes sense. What if that time dropped to 20 minutes and volume tripled — would that change how you think about headcount?" },
  ];
  return (
    <div style={{ borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'var(--bg-panel)', backdropFilter: 'blur(12px)', overflow: 'hidden' }}>
      <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(77,120,255,0.1)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00d4ff', boxShadow: '0 0 8px #00d4ff', animation: 'pulse 2s infinite' }} />
        <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Live call simulation — AI Buyer: Sarah, VP Ops</span>
      </div>
      <div className="train-mock-scroll" style={{ padding: '0.875rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: 220, overflowY: 'auto' }}>
        {messages.map((m, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{
              maxWidth: '80%', padding: '0.5rem 0.75rem', borderRadius: 10,
              background: m.role === 'user' ? 'rgba(0,51,230,0.25)' : 'rgba(77,120,255,0.08)',
              border: m.role === 'user' ? '1px solid rgba(0,51,230,0.3)' : '1px solid rgba(77,120,255,0.12)',
              fontFamily: 'Outfit, sans-serif', fontSize: '0.78rem', color: '#b9cdff', lineHeight: 1.5,
            }}>
              {m.text}
            </div>
          </div>
        ))}
      </div>
      <div style={{ padding: '0.5rem 1rem 0.75rem', display: 'flex', gap: 6 }}>
        <div style={{ flex: 1, padding: '0.4rem 0.75rem', borderRadius: 8, background: 'rgba(77,120,255,0.06)', border: '1px solid rgba(77,120,255,0.15)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgba(133,168,255,0.4)' }}>
          Your response...
        </div>
        <button style={{ padding: '0.4rem 0.7rem', borderRadius: 8, background: 'linear-gradient(135deg, #0033e6, #0066ff)', border: 'none', cursor: 'pointer' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
        </button>
      </div>
    </div>
  );
}

function AdminMock() {
  const rows = [
    { name: 'Meridian AI', users: 18, emails: 4210, plan: 'Pro', status: 'active' },
    { name: 'Stackline', users: 7, emails: 1840, plan: 'Starter', status: 'active' },
    { name: 'Vaultex', users: 3, emails: 280, plan: 'Demo', status: 'trial' },
  ];
  return (
    <div style={{ borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'var(--bg-panel)', backdropFilter: 'blur(12px)', overflow: 'hidden' }}>
      <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(77,120,255,0.1)' }}>
        <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>All Workspaces</div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', background: 'transparent' }}>
        <thead style={{ background: 'transparent' }}>
          <tr style={{ background: 'rgba(77,120,255,0.04)' }}>
            {['Tenant', 'Users', 'Emails', 'Plan', 'Status'].map(h => (
              <th key={h} style={{ padding: '0.5rem 0.75rem', textAlign: 'left', fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgba(133,168,255,0.6)', fontWeight: 500, letterSpacing: '0.06em', textTransform: 'uppercase', background: 'transparent' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody style={{ background: 'transparent' }}>
          {rows.map((r, i) => (
            <tr key={r.name} style={{ borderTop: '1px solid rgba(77,120,255,0.07)', background: i % 2 === 0 ? 'transparent' : 'rgba(77,120,255,0.03)' }}>
              <td style={{ padding: '0.6rem 0.75rem', fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 600, background: 'transparent' }}>{r.name}</td>
              <td style={{ padding: '0.6rem 0.75rem', fontFamily: 'Share Tech Mono, monospace', fontSize: '0.78rem', color: '#a8bfff', background: 'transparent' }}>{r.users}</td>
              <td style={{ padding: '0.6rem 0.75rem', fontFamily: 'Share Tech Mono, monospace', fontSize: '0.78rem', color: '#a8bfff', background: 'transparent' }}>{r.emails.toLocaleString()}</td>
              <td style={{ padding: '0.6rem 0.75rem', background: 'transparent' }}>
                <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', padding: '0.15rem 0.5rem', borderRadius: 4, background: r.plan === 'Pro' ? 'rgba(0,51,230,0.2)' : r.plan === 'Demo' ? 'rgba(245,158,11,0.1)' : 'rgba(77,120,255,0.08)', color: r.plan === 'Pro' ? 'var(--text-secondary)' : r.plan === 'Demo' ? '#f59e0b' : '#6b7280' }}>{r.plan}</span>
              </td>
              <td style={{ padding: '0.6rem 0.75rem', background: 'transparent' }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: r.status === 'active' ? '#22c55e' : '#f59e0b', display: 'inline-block', marginRight: 6 }} />
                <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgba(133,168,255,0.7)' }}>{r.status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export function PlatformPage() {
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh' }}>
      <PublicNav />

      {/* ── Hero ── */}
      <section style={{ padding: '130px 2rem 5rem', textAlign: 'center' }}>
        <Reveal>
          <SectionLabel>Platform</SectionLabel>
          <h1 style={{
            fontFamily: 'Outfit, sans-serif', fontWeight: 700,
            fontSize: 'clamp(2.5rem, 6vw, 4.25rem)',
            color: 'var(--text-primary)', letterSpacing: '-0.03em', lineHeight: 1.08,
            marginBottom: '1.25rem',
          }}>
            Every tool your sales team<br />
            <span style={{ background: 'linear-gradient(135deg, #4d78ff, #00d4ff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              needs in one neural stack
            </span>
          </h1>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: 560, margin: '0 auto', lineHeight: 1.75 }}>
            Neurobound connects AI to every stage of your outbound motion — from research to email to call coaching — in a single, secure platform.
          </p>
        </Reveal>

        {/* Stat pills */}
        <Reveal delay={150}>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '2.5rem' }}>
            {[
              { val: '< 10s', label: 'prospect research' },
              { val: '3×', label: 'reply rate improvement' },
              { val: '100%', label: 'server-side AI calls' },
              { val: 'SOC 2', label: 'compliant architecture' },
            ].map(({ val, label }) => (
              <div key={label} style={{ padding: '0.5rem 1.25rem', borderRadius: 999, background: 'rgba(0,51,230,0.08)', border: '1px solid rgba(0,51,230,0.2)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: '0.9rem', color: '#4d78ff' }}>{val}</span>
                <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{label}</span>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ── Feature Sections ── */}
      <section style={{ padding: '3rem 2rem 6rem', maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6rem' }}>

        <FeatureRow
          delay={0}
          label="Generate"
          title="Hyper-personalized cold emails in seconds"
          subtitle="Neurobound's generation engine analyzes your prospect's role, company signals, and industry triggers, then writes tailored cold emails using battle-tested frameworks. Every draft is different. Every draft is on-brief."
          caps={['SPIN · AIDA · PAS · STAR frameworks', 'Tone & length calibration', 'Signal-aware personalization', 'One-click regeneration', 'Multi-provider AI backbone']}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
          }
          mockUI={<GenerateMock />}
        />

        <FeatureRow
          delay={0}
          reverse
          label="Research"
          title="Deep prospect intelligence in under 10 seconds"
          subtitle="Stop spending 30 minutes per account. Neurobound surfaces real-time hiring signals, funding events, tech stack changes, and competitive triggers — ranked by signal strength so you know exactly what to lead with."
          caps={['Real-time signal detection', 'Funding & hiring triggers', 'Tech stack intelligence', 'Strength scoring (High/Med/Low)', 'Signal-to-email auto-linking']}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          }
          mockUI={<ResearchMock />}
        />

        <FeatureRow
          delay={0}
          label="Train"
          title="AI call simulation with real coaching feedback"
          subtitle="Your reps practice against an AI buyer calibrated to your ICP — industry, role, typical objections, even personality. After every session they get a coaching report breaking down what worked, what didn't, and what to say next time."
          caps={['ICP-calibrated AI personas', 'Objection simulation', 'Real-time conversation scoring', 'Post-call coaching reports', 'Custom call scenarios']}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.62 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
          }
          mockUI={<TrainMock />}
        />

        <FeatureRow
          delay={0}
          reverse
          label="Admin"
          title="Full tenant control and usage visibility"
          subtitle="Workspace admins get a complete picture of team usage — emails generated, researches run, calls completed — plus user management and role-based access. Super admins can provision and monitor all tenants from a single dashboard."
          caps={['Per-tenant usage dashboards', 'User management & roles', 'Demo mode with expiry', 'AI provider configuration', 'Global super-admin view']}
          icon={
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
            </svg>
          }
          mockUI={<AdminMock />}
        />
      </section>

      {/* ── Security & Infra ── */}
      <section style={{ padding: '5rem 2rem 7rem', background: DARKER_BG }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <Reveal>
            <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
              <SectionLabel>Security & Infrastructure</SectionLabel>
              <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: 'var(--text-primary)', letterSpacing: '-0.025em' }}>
                Built secure from day one
              </h2>
            </div>
          </Reveal>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' }}>
            {[
              {
                icon: '🔒',
                title: 'API keys server-side only',
                body: 'All AI calls originate from the gateway — never the browser. API keys for OpenAI, Gemini, and Anthropic live only in server environment variables.',
              },
              {
                icon: '🏢',
                title: 'Full tenant isolation',
                body: 'Row-level security on every database table. Each workspace\'s data is completely isolated — enforced at the database level, not just in application code.',
              },
              {
                icon: '🔑',
                title: 'JWT-based auth',
                body: 'Supabase-issued JWTs carry tenant_id claims. Every gateway route validates the token and extracts identity — no session state server-side.',
              },
              {
                icon: '📊',
                title: 'Append-only usage logs',
                body: 'Usage events are never mutated — only appended. Full audit trail of every AI call, token count, and feature interaction across your workspace.',
              },
              {
                icon: '🛡️',
                title: 'Encrypted AI keys',
                body: 'Tenant-provided AI keys are encrypted at rest using AES-256. Decrypted only at call time inside the gateway, never logged or exposed.',
              },
              {
                icon: '⚡',
                title: 'Rate limiting & quotas',
                body: 'Gateway-enforced rate limits and demo quotas prevent runaway usage. All limits are configurable per plan and enforced before any AI call is made.',
              },
            ].map(({ icon, title, body }, i) => (
              <Reveal key={title} delay={i * 60}>
                <div style={{ padding: '1.75rem', borderRadius: 16, background: 'rgba(8,16,48,0.5)', border: '1px solid rgba(77,120,255,0.1)', height: '100%' }}>
                  <div style={{ fontSize: '1.5rem', marginBottom: '0.875rem' }}>{icon}</div>
                  <h4 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>{title}</h4>
                  <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.85rem', color: '#b0c8ff', lineHeight: 1.7, margin: 0 }}>{body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section style={{ padding: '6rem 2rem', textAlign: 'center' }}>
        <Reveal>
          <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 3rem)', color: 'var(--text-primary)', letterSpacing: '-0.025em', marginBottom: '1rem' }}>
            See it in your own workspace
          </h2>
          <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1rem', color: 'var(--text-secondary)', marginBottom: '2rem' }}>
            14-day trial, no card, full platform access.
          </p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => navigate('/login')}
              style={{
                fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                padding: '0.9rem 2.25rem', borderRadius: 12,
                background: 'linear-gradient(135deg, #0033e6, #0066ff)',
                color: 'white', border: 'none', cursor: 'pointer',
                boxShadow: '0 0 40px rgba(0,51,230,0.4)', transition: 'all 0.25s ease',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 60px rgba(0,51,230,0.6)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'none'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 40px rgba(0,51,230,0.4)'; }}
            >
              Start free trial
            </button>
            <button
              onClick={() => navigate('/pricing')}
              style={{
                fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                padding: '0.9rem 2.25rem', borderRadius: 12,
                background: 'rgba(77,120,255,0.08)', color: 'var(--text-secondary)',
                border: '1px solid rgba(77,120,255,0.25)', cursor: 'pointer', transition: 'all 0.25s ease',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-panel-border)'; (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(77,120,255,0.08)'; (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'; }}
            >
              View pricing
            </button>
          </div>
        </Reveal>
      </section>

      <PublicFooter />

      <style>{`
        * { box-sizing: border-box; }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
        .train-mock-scroll::-webkit-scrollbar { width: 4px; }
        .train-mock-scroll::-webkit-scrollbar-track { background: transparent; }
        .train-mock-scroll::-webkit-scrollbar-thumb { background: rgba(77,120,255,0.25); border-radius: 999px; }
        .train-mock-scroll::-webkit-scrollbar-thumb:hover { background: rgba(77,120,255,0.45); }
        .train-mock-scroll { scrollbar-width: thin; scrollbar-color: rgba(77,120,255,0.25) transparent; }
      `}</style>
    </div>
  );
}
