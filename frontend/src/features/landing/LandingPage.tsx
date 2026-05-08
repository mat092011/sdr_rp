import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PublicNav } from './PublicNav';
import { PublicFooter } from './PricingPage';

// ─── Neural Network Canvas ────────────────────────────────────────────────────

interface NeuralNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

function NeuralCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: -9999, y: -9999 });
  const nodesRef = useRef<NeuralNode[]>([]);
  const frameRef = useRef(0);
  const animRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const initNodes = () => {
      const count = Math.max(40, Math.floor((canvas.width * canvas.height) / 14000));
      nodesRef.current = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        radius: Math.random() * 2 + 1.2,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const resize = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      initNodes();
    };

    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    window.addEventListener('mousemove', onMouseMove);

    const draw = () => {
      frameRef.current++;
      const t = frameRef.current * 0.008;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const nodes = nodesRef.current;
      const mouse = mouseRef.current;

      nodes.forEach(n => {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > canvas.width) { n.vx *= -1; n.x = Math.max(0, Math.min(canvas.width, n.x)); }
        if (n.y < 0 || n.y > canvas.height) { n.vy *= -1; n.y = Math.max(0, Math.min(canvas.height, n.y)); }
      });

      // Connections
      const MAX_DIST = 170;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist >= MAX_DIST) continue;

          const ratio = 1 - dist / MAX_DIST;
          const mda = Math.sqrt((a.x - mouse.x) ** 2 + (a.y - mouse.y) ** 2);
          const mdb = Math.sqrt((b.x - mouse.x) ** 2 + (b.y - mouse.y) ** 2);
          const mouseProx = Math.max(0, 1 - Math.min(mda, mdb) / 220);

          const alpha = ratio * (0.18 + mouseProx * 0.45);
          const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
          grad.addColorStop(0, `rgba(0, 51, 230, ${alpha})`);
          grad.addColorStop(0.5, `rgba(0, 180, 255, ${alpha * 1.4})`);
          grad.addColorStop(1, `rgba(0, 51, 230, ${alpha})`);

          ctx.beginPath();
          ctx.strokeStyle = grad;
          ctx.lineWidth = 0.7 + mouseProx * 0.6;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Nodes
      nodes.forEach(n => {
        const md = Math.sqrt((n.x - mouse.x) ** 2 + (n.y - mouse.y) ** 2);
        const mBoost = Math.max(0, 1 - md / 160);
        const pulse = Math.sin(t * 1.8 + n.phase) * 0.25 + 0.75;
        const bright = pulse + mBoost * 0.5;
        const r = n.radius * (1 + mBoost * 1.2);

        // Glow
        const grd = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * 6);
        grd.addColorStop(0, `rgba(0, 100, 255, ${bright * 0.25})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.beginPath();
        ctx.fillStyle = grd;
        ctx.arc(n.x, n.y, r * 6, 0, Math.PI * 2);
        ctx.fill();

        // Core
        const coreR = Math.round(80 + mBoost * 150);
        const coreG = Math.round(120 + mBoost * 80);
        ctx.beginPath();
        ctx.fillStyle = `rgba(${coreR}, ${coreG}, 255, ${bright * 0.9})`;
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
      });

      animRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animRef.current);
      ro.disconnect();
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 w-full h-full ${className}`}
    />
  );
}

// ─── Animated Counter ─────────────────────────────────────────────────────────

function Counter({ target, suffix = '', prefix = '' }: { target: number; suffix?: string; prefix?: string }) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || started.current) return;
      started.current = true;
      const duration = 1800;
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - p, 3);
        const raw = ease * target;
        setVal(target < 100 ? Math.round(raw * 10) / 10 : Math.round(raw));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.3 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [target]);

  return <span ref={ref}>{prefix}{val.toLocaleString()}{suffix}</span>;
}

// ─── Section Reveal ───────────────────────────────────────────────────────────

function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); obs.disconnect(); }
    }, { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(28px)',
        transition: `opacity 0.7s ease ${delay}ms, transform 0.7s ease ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

// ─── Feature Card ─────────────────────────────────────────────────────────────

function FeatureCard({
  icon, title, description, capabilities, delay,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  capabilities: string[];
  delay?: number;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <Reveal delay={delay}>
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          background: hovered
            ? 'linear-gradient(135deg, rgba(0,51,230,0.18) 0%, rgba(0,180,255,0.08) 100%)'
            : 'var(--bg-panel)',
          border: hovered ? '1px solid rgba(0,120,255,0.5)' : '1px solid rgba(77,120,255,0.15)',
          backdropFilter: 'blur(16px)',
          borderRadius: '20px',
          padding: '2rem',
          transition: 'all 0.35s ease',
          transform: hovered ? 'translateY(-4px)' : 'none',
          boxShadow: hovered ? '0 20px 60px rgba(0,51,230,0.2)' : '0 4px 20px rgba(0,0,0,0.3)',
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '1.25rem',
            boxShadow: '0 4px 20px rgba(0,51,230,0.4)',
          }}
        >
          {icon}
        </div>
        <h3 style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
          {title}
        </h3>
        <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '1.25rem' }}>
          {description}
        </p>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {capabilities.map(cap => (
            <li key={cap} style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'Outfit, sans-serif', fontSize: '0.825rem', color: '#b9cdff', marginBottom: '0.4rem' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'linear-gradient(135deg, #0033e6, #00d4ff)', flexShrink: 0 }} />
              {cap}
            </li>
          ))}
        </ul>
      </div>
    </Reveal>
  );
}

// ─── Landing Page ─────────────────────────────────────────────────────────────

const DARK_BG = 'var(--bg-base)';
const DARKER_BG = '#020710';

export function LandingPage() {
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div style={{ background: DARK_BG, minHeight: '100vh', overflowX: 'hidden' }}>
      <PublicNav />

      {/* ── Hero ── */}
      <section style={{ position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <NeuralCanvas />

        {/* Dark gradient overlay */}
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 80% 60% at 50% 40%, rgba(0,51,230,0.08) 0%, transparent 60%)' }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '30%', background: `linear-gradient(to bottom, transparent, ${DARK_BG})` }} />
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '20%', background: `linear-gradient(to bottom, ${DARK_BG}, transparent)` }} />

        {/* Hero content */}
        <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', padding: '0 1.5rem', maxWidth: 960 }}>
          {/* Badge */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '0.35rem 1rem', borderRadius: 999,
            background: 'rgba(0,51,230,0.12)', border: '1px solid rgba(0,51,230,0.3)',
            marginBottom: '2rem',
            animation: 'fadeInDown 0.6s ease both',
          }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#00d4ff', display: 'inline-block', boxShadow: '0 0 8px #00d4ff', animation: 'pulse 2s infinite' }} />
            <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-secondary)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              AI-Native Sales Intelligence
            </span>
          </div>

          <h1 style={{
            fontFamily: 'Outfit, sans-serif',
            fontWeight: 700,
            fontSize: 'clamp(2rem, 5.5vw, 5.5rem)',
            lineHeight: 1.0,
            letterSpacing: '-0.01em',
            color: 'var(--text-primary)',
            marginBottom: '1.5rem',
            animation: 'fadeInUp 0.7s ease 0.1s both',
          }}>
            Close Deals at the<br />
            <span style={{
              background: 'linear-gradient(135deg, #4d78ff 0%, #00d4ff 60%, #4d78ff 100%)',
              backgroundSize: '200% 100%',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              animation: 'shimmer 4s linear infinite',
            }}>
              Speed of Thought
            </span>
          </h1>

          <p style={{
            fontFamily: 'Outfit, sans-serif',
            fontSize: 'clamp(1rem, 2.5vw, 1.2rem)',
            color: 'var(--text-secondary)',
            maxWidth: 580,
            margin: '0 auto 2.5rem',
            lineHeight: 1.7,
            animation: 'fadeInUp 0.7s ease 0.2s both',
          }}>
            Neurobound binds neural intelligence to your outbound workflow — generating hyper-personalized emails, researching prospects in seconds, and training your reps with AI-simulated calls.
          </p>

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', animation: 'fadeInUp 0.7s ease 0.3s both' }}>
            <button
              onClick={() => navigate('/login')}
              style={{
                fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                padding: '0.85rem 2.25rem', borderRadius: 12,
                background: 'linear-gradient(135deg, #0033e6 0%, #0066ff 100%)',
                color: 'white', border: 'none', cursor: 'pointer',
                boxShadow: '0 0 40px rgba(0,51,230,0.4), 0 4px 20px rgba(0,0,0,0.3)',
                transition: 'all 0.25s ease',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 60px rgba(0,51,230,0.6), 0 8px 30px rgba(0,0,0,0.4)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'none'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 40px rgba(0,51,230,0.4), 0 4px 20px rgba(0,0,0,0.3)'; }}
            >
              Start for Free
            </button>
            <button
              onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
              style={{
                fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                padding: '0.85rem 2.25rem', borderRadius: 12,
                background: 'rgba(77,120,255,0.08)',
                color: 'var(--text-secondary)', border: '1px solid rgba(77,120,255,0.25)', cursor: 'pointer',
                transition: 'all 0.25s ease',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-panel-border)'; (e.currentTarget as HTMLElement).style.color = 'var(--text-primary)'; (e.currentTarget as HTMLElement).style.borderColor = 'rgba(77,120,255,0.5)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(77,120,255,0.08)'; (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'; (e.currentTarget as HTMLElement).style.borderColor = 'rgba(77,120,255,0.25)'; }}
            >
              See How It Works
            </button>
          </div>
        </div>

        {/* Scroll indicator */}
        <div style={{
          position: 'absolute', bottom: '2rem', left: '50%', transform: 'translateX(-50%)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
          animation: 'fadeIn 1s ease 1s both',
        }}>
          <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgba(133,168,255,0.5)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>scroll</span>
          <div style={{ width: 1, height: 40, background: 'linear-gradient(to bottom, rgba(77,120,255,0.4), transparent)', animation: 'pulse 2s infinite' }} />
        </div>
      </section>

      {/* ── Trusted By ── */}
      <section style={{ background: DARKER_BG, padding: '2.5rem 0', borderTop: '1px solid rgba(77,120,255,0.08)', borderBottom: '1px solid rgba(77,120,255,0.08)', overflow: 'hidden' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgba(133,168,255,0.45)', letterSpacing: '0.15em', textTransform: 'uppercase' }}>
            Trusted by forward-thinking sales teams
          </span>
        </div>
        <div style={{ display: 'flex', gap: '4rem', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', padding: '0 2rem' }}>
          {['Meridian AI', 'Stackline', 'Vaultex', 'Orbis Labs', 'Crescent IO', 'Nexlayer'].map(name => (
            <span key={name} style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.05rem',
              color: 'rgba(133,168,255,0.28)',
              letterSpacing: '-0.01em',
              transition: 'color 0.2s',
            }}
              onMouseEnter={e => (e.currentTarget.style.color = 'rgba(133,168,255,0.6)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(133,168,255,0.28)')}
            >
              {name}
            </span>
          ))}
        </div>
      </section>

      {/* ── Stats ── */}
      <section style={{ padding: '6rem 2rem', maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem' }}>
          {[
            { val: 847, suffix: '+', label: 'Companies onboarded' },
            { val: 2.4, suffix: 'M+', label: 'Emails generated', prefix: '' },
            { val: 94, suffix: '%', label: 'Satisfaction rate' },
            { val: 320, suffix: '%', label: 'Average reply rate lift' },
          ].map(({ val, suffix, label }) => (
            <Reveal key={label}>
              <div style={{ textAlign: 'center', padding: '2rem 1rem', borderRadius: 16, background: 'rgba(8,16,48,0.4)', border: '1px solid rgba(77,120,255,0.1)' }}>
                <div style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: 'clamp(2rem, 5vw, 3rem)', fontWeight: 400, color: '#4d78ff', marginBottom: '0.5rem', letterSpacing: '-0.02em' }}>
                  <Counter target={val} suffix={suffix} />
                </div>
                <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{label}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" style={{ padding: '5rem 2rem 7rem', background: DARKER_BG }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <Reveal>
            <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
              <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: '#0033e6', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to right, transparent, #0033e6)' }} />
                Platform
                <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to left, transparent, #0033e6)' }} />
              </div>
              <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(2rem, 4vw, 3rem)', color: 'var(--text-primary)', letterSpacing: '-0.025em', lineHeight: 1.1 }}>
                Three tools.<br />One neural stack.
              </h2>
            </div>
          </Reveal>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
            <FeatureCard
              delay={0}
              icon={
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              }
              title="Generate"
              description="Craft hyper-personalized cold emails in seconds. Our neural models analyze your prospect's role, company signals, and pain points to produce copy that converts."
              capabilities={[
                'Multi-framework email templates',
                'Tone & length calibration',
                'Signal-aware personalization',
                'One-click regeneration',
              ]}
            />
            <FeatureCard
              delay={100}
              icon={
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                  <line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" />
                </svg>
              }
              title="Research"
              description="Deep prospect intelligence in under 10 seconds. Surface hiring signals, funding events, tech stack shifts, and competitive triggers — all ranked by relevance."
              capabilities={[
                'Real-time company signal scraping',
                'Hiring & funding triggers',
                'Tech stack intelligence',
                'Signal strength scoring',
              ]}
            />
            <FeatureCard
              delay={200}
              icon={
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.62 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
              }
              title="Train"
              description="Simulate real sales calls with an AI persona calibrated to your ideal customer profile. Get instant objection handling feedback and coaching after every session."
              capabilities={[
                'AI-powered call simulation',
                'Objection handling practice',
                'Real-time call coaching',
                'Post-call performance report',
              ]}
            />
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section id="how-it-works" style={{ padding: '7rem 2rem', maxWidth: 900, margin: '0 auto' }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: '4rem' }}>
            <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: '#0033e6', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to right, transparent, #0033e6)' }} />
              How It Works
              <span style={{ display: 'block', height: 1, width: 32, background: 'linear-gradient(to left, transparent, #0033e6)' }} />
            </div>
            <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: 'var(--text-primary)', letterSpacing: '-0.025em' }}>
              From zero to pipeline in minutes
            </h2>
          </div>
        </Reveal>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {[
            { num: '01', title: 'Connect your workspace', body: 'Your team is onboarded in minutes. Roles, permissions, and AI provider config are set by your admin — no engineering needed.' },
            { num: '02', title: 'Research and generate', body: 'Paste a LinkedIn URL or company name. Neurobound surfaces live signals, then writes tailored emails using proven frameworks — SPIN, AIDA, PAS, and more.' },
            { num: '03', title: 'Train and close', body: 'Run call simulations against an AI buyer. Get coached after each session. Ship better reps, faster.' },
          ].map(({ num, title, body }, i) => (
            <Reveal key={num} delay={i * 120}>
              <div style={{
                display: 'grid', gridTemplateColumns: '80px 1fr', gap: '2rem', alignItems: 'start',
                padding: '2rem', borderRadius: 16, background: 'rgba(8,16,48,0.3)', border: '1px solid rgba(77,120,255,0.1)',
              }}>
                <div style={{ fontFamily: 'Share Tech Mono, monospace', fontSize: '2.5rem', color: 'rgba(0,51,230,0.35)', lineHeight: 1 }}>
                  {num}
                </div>
                <div>
                  <h3 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.125rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>{title}</h3>
                  <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>{body}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── Testimonials ── */}
      <section style={{ padding: '5rem 2rem 7rem', background: DARKER_BG }}>
        <div style={{ maxWidth: 1000, margin: '0 auto' }}>
          <Reveal>
            <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
              <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: 'var(--text-primary)', letterSpacing: '-0.025em' }}>
                What sales teams say
              </h2>
            </div>
          </Reveal>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
            {[
              {
                quote: "We went from 200 personalized emails a week to over 2,000 — without adding headcount. Neurobound completely changed what our SDR team thought was possible.",
                name: 'Sarah Chen',
                role: 'VP of Sales, Meridian AI',
                delay: 0,
              },
              {
                quote: "The call simulator is insane. My new reps are handling objections on day 5 that used to take months to learn. The coaching feedback after each call is surgical.",
                name: 'Marcus Webb',
                role: 'Head of Growth, Stackline',
                delay: 100,
              },
              {
                quote: "Research used to mean 30 minutes per account. Now it's 8 seconds and I actually know what to say. Our reply rates tripled in the first month.",
                name: 'Priya Nair',
                role: 'Senior SDR, Vaultex',
                delay: 200,
              },
            ].map(({ quote, name, role, delay }) => (
              <Reveal key={name} delay={delay}>
                <div style={{
                  padding: '2rem',
                  borderRadius: 20,
                  background: 'rgba(8,16,48,0.5)',
                  border: '1px solid rgba(77,120,255,0.12)',
                  backdropFilter: 'blur(12px)',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.5rem',
                }}>
                  <div style={{ color: '#0033e6', fontSize: '2rem', lineHeight: 1, fontFamily: 'Georgia, serif' }}>"</div>
                  <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.95rem', color: '#b9cdff', lineHeight: 1.75, margin: 0, flex: 1 }}>
                    {quote}
                  </p>
                  <div>
                    <div style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{name}</div>
                    <div style={{ fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: '#4d78ff' }}>{role}</div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final CTA ── */}
      <section style={{ padding: '8rem 2rem', position: 'relative', overflow: 'hidden' }}>
        {/* Background neural canvas */}
        <div style={{ position: 'absolute', inset: 0, opacity: 0.4 }}>
          <NeuralCanvas />
        </div>
        <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 70% at 50% 50%, rgba(0,51,230,0.1) 0%, ${DARK_BG} 70%)` }} />

        <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', maxWidth: 700, margin: '0 auto' }}>
          <Reveal>
            <h2 style={{
              fontFamily: 'Outfit, sans-serif', fontWeight: 700,
              fontSize: 'clamp(2rem, 5vw, 3.5rem)',
              color: 'var(--text-primary)', letterSpacing: '-0.03em',
              lineHeight: 1.1, marginBottom: '1.25rem',
            }}>
              Ready to outbound at<br />
              <span style={{
                background: 'linear-gradient(135deg, #4d78ff, #00d4ff)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}>
                neural speed?
              </span>
            </h2>
            <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.05rem', color: 'var(--text-secondary)', marginBottom: '2.5rem', lineHeight: 1.7 }}>
              Join 847+ companies already using Neurobound to scale their outbound without scaling headcount.
            </p>
            <button
              onClick={() => navigate('/login')}
              style={{
                fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1.05rem',
                padding: '1rem 2.75rem', borderRadius: 14,
                background: 'linear-gradient(135deg, #0033e6 0%, #0066ff 100%)',
                color: 'white', border: 'none', cursor: 'pointer',
                boxShadow: '0 0 50px rgba(0,51,230,0.45), 0 8px 32px rgba(0,0,0,0.4)',
                transition: 'all 0.25s ease',
                letterSpacing: '0.01em',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-3px) scale(1.02)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 70px rgba(0,51,230,0.65), 0 12px 40px rgba(0,0,0,0.5)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = 'none'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 50px rgba(0,51,230,0.45), 0 8px 32px rgba(0,0,0,0.4)'; }}
            >
              Request Demo Access
            </button>
            <div style={{ marginTop: '1rem', fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'rgba(133,168,255,0.45)' }}>
              No credit card required · 14-day free trial · Cancel anytime
            </div>
          </Reveal>
        </div>
      </section>

      <PublicFooter />

      {/* ── Global Styles ── */}
      <style>{`
        @keyframes fadeInDown {
          from { opacity: 0; transform: translateY(-16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes shimmer {
          0%   { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
        * { box-sizing: border-box; }
        html { scroll-behavior: smooth; }
      `}</style>
    </div>
  );
}
