import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PublicNav } from './PublicNav';
import { PublicFooter } from './PricingPage';
const DARK_BG = 'var(--bg-base)';
const DARKER_BG = '#020710';
function Reveal({ children, delay = 0, className = '' }) {
    const ref = useRef(null);
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el)
            return;
        const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) {
            setVisible(true);
            obs.disconnect();
        } }, { threshold: 0.08 });
        obs.observe(el);
        return () => obs.disconnect();
    }, []);
    return (_jsx("div", { ref: ref, className: className, style: { opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateY(24px)', transition: `opacity 0.65s ease ${delay}ms, transform 0.65s ease ${delay}ms` }, children: children }));
}
function SectionLabel({ children }) {
    return (_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: '1rem' }, children: [_jsx("span", { style: { display: 'block', height: 1, width: 28, background: 'linear-gradient(to right, transparent, #0033e6)' } }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: '#0033e6', letterSpacing: '0.15em', textTransform: 'uppercase' }, children: children }), _jsx("span", { style: { display: 'block', height: 1, width: 28, background: 'linear-gradient(to left, transparent, #0033e6)' } })] }));
}
function CapBadge({ children }) {
    return (_jsxs("span", { style: {
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '0.3rem 0.75rem', borderRadius: 999,
            background: 'rgba(0,51,230,0.1)', border: '1px solid rgba(0,51,230,0.2)',
            fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-secondary)',
        }, children: [_jsx("span", { style: { width: 5, height: 5, borderRadius: '50%', background: '#00d4ff', flexShrink: 0 } }), children] }));
}
function FeatureRow({ icon, label, title, subtitle, caps, mockUI, reverse = false, delay = 0, }) {
    return (_jsx(Reveal, { delay: delay, children: _jsxs("div", { style: {
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '3rem',
                alignItems: 'center',
                direction: reverse ? 'rtl' : 'ltr',
            }, children: [_jsxs("div", { style: { direction: 'ltr' }, children: [_jsx("div", { style: {
                                width: 44, height: 44, borderRadius: 11,
                                background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                boxShadow: '0 4px 20px rgba(0,51,230,0.35)',
                                marginBottom: '1.25rem',
                            }, children: icon }), _jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: '#4d78ff', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '0.5rem' }, children: label }), _jsx("h3", { style: {
                                fontFamily: 'Outfit, sans-serif', fontWeight: 700,
                                fontSize: 'clamp(1.6rem, 3vw, 2.25rem)',
                                color: 'var(--text-primary)', letterSpacing: '-0.025em', lineHeight: 1.15,
                                marginBottom: '1rem',
                            }, children: title }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.95rem', color: '#b0c8ff', lineHeight: 1.75, marginBottom: '1.5rem' }, children: subtitle }), _jsx("div", { style: { display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }, children: caps.map(c => _jsx(CapBadge, { children: c }, c)) })] }), _jsx("div", { style: { direction: 'ltr' }, children: mockUI })] }) }));
}
// ── Mock UIs ──────────────────────────────────────────────────────────────────
function GenerateMock() {
    return (_jsxs("div", { style: { borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'var(--bg-panel)', backdropFilter: 'blur(12px)', overflow: 'hidden', fontSize: '0.8rem' }, children: [_jsx("div", { style: { borderBottom: '1px solid rgba(77,120,255,0.1)', padding: '0.75rem 1rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }, children: ['SPIN', 'AIDA', 'PAS', 'STAR'].map((f, i) => (_jsx("span", { style: { padding: '0.2rem 0.6rem', borderRadius: 6, background: i === 0 ? 'rgba(0,51,230,0.3)' : 'rgba(77,120,255,0.07)', color: i === 0 ? 'var(--text-secondary)' : 'rgba(133,168,255,0.4)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem' }, children: f }, f))) }), _jsxs("div", { style: { padding: '1rem' }, children: [_jsx("div", { style: { fontFamily: 'Outfit, sans-serif', color: 'rgba(133,168,255,0.4)', fontSize: '0.7rem', marginBottom: '0.5rem' }, children: "GENERATED EMAIL" }), _jsxs("div", { style: { fontFamily: 'Outfit, sans-serif', color: '#b9cdff', lineHeight: 1.65, fontSize: '0.82rem' }, children: [_jsx("p", { style: { marginBottom: '0.5rem' }, children: "Hi Marcus," }), _jsx("p", { style: { marginBottom: '0.5rem' }, children: "Noticed Stackline just expanded into EU markets \u2014 congrats on the Series B. With a new region often comes an 3\u20134\u00D7 increase in outbound volume needs." }), _jsx("p", { style: { marginBottom: '0.5rem' }, children: "We help sales teams like yours scale that volume without scaling headcount. Meridian AI went from 200 to 2,000 personalized emails/week in their first month." }), _jsx("p", { children: "Worth a 15-minute conversation?" })] }), _jsxs("div", { style: { marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(77,120,255,0.1)', display: 'flex', gap: 8 }, children: [_jsx("button", { style: { padding: '0.35rem 0.75rem', borderRadius: 7, background: 'linear-gradient(135deg, #0033e6, #0066ff)', color: 'white', border: 'none', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }, children: "Copy" }), _jsx("button", { style: { padding: '0.35rem 0.75rem', borderRadius: 7, background: 'rgba(77,120,255,0.08)', color: 'var(--text-secondary)', border: '1px solid rgba(77,120,255,0.15)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', cursor: 'pointer' }, children: "Regenerate" })] })] })] }));
}
function ResearchMock() {
    const signals = [
        { label: 'Series B — $42M raised', strength: 'high', ago: '3d ago' },
        { label: 'Hiring 12 SDRs in EU', strength: 'high', ago: '1w ago' },
        { label: 'Migrated to Snowflake', strength: 'med', ago: '2w ago' },
        { label: 'New VP Sales hired', strength: 'med', ago: '3w ago' },
        { label: 'Tech stack: Salesforce, Outreach', strength: 'low', ago: '1mo ago' },
    ];
    const colors = { high: '#00d4ff', med: '#f59e0b', low: '#6b7280' };
    return (_jsxs("div", { style: { borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'var(--bg-panel)', backdropFilter: 'blur(12px)', overflow: 'hidden' }, children: [_jsxs("div", { style: { padding: '0.875rem 1rem', borderBottom: '1px solid rgba(77,120,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, children: [_jsxs("div", { children: [_jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }, children: "Stackline" }), _jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: '#4d78ff' }, children: "stackline.com \u00B7 340 employees \u00B7 SaaS" })] }), _jsx("div", { style: { fontFamily: 'Share Tech Mono, monospace', fontSize: '0.7rem', color: '#00d4ff', background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 6, padding: '0.2rem 0.5rem' }, children: "HIGH SIGNAL" })] }), _jsx("div", { style: { padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }, children: signals.map(s => (_jsxs("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid rgba(77,120,255,0.06)' }, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("span", { style: { width: 6, height: 6, borderRadius: '50%', background: colors[s.strength], flexShrink: 0, boxShadow: `0 0 6px ${colors[s.strength]}` } }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: '#b9cdff' }, children: s.label })] }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgba(133,168,255,0.4)' }, children: s.ago })] }, s.label))) })] }));
}
function TrainMock() {
    const messages = [
        { role: 'ai', text: "Thanks for reaching out. We're actually pretty happy with our current solution — what makes you think we'd need to switch?" },
        { role: 'user', text: "Totally fair. I'm not here to push a switch — just to understand if there's a gap. What's your current outbound volume per rep per week?" },
        { role: 'ai', text: "Maybe 80–100 emails. Takes up most of their morning." },
        { role: 'user', text: "That makes sense. What if that time dropped to 20 minutes and volume tripled — would that change how you think about headcount?" },
    ];
    return (_jsxs("div", { style: { borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'var(--bg-panel)', backdropFilter: 'blur(12px)', overflow: 'hidden' }, children: [_jsxs("div", { style: { padding: '0.75rem 1rem', borderBottom: '1px solid rgba(77,120,255,0.1)', display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("span", { style: { width: 8, height: 8, borderRadius: '50%', background: '#00d4ff', boxShadow: '0 0 8px #00d4ff', animation: 'pulse 2s infinite' } }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-secondary)' }, children: "Live call simulation \u2014 AI Buyer: Sarah, VP Ops" })] }), _jsx("div", { className: "train-mock-scroll", style: { padding: '0.875rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: 220, overflowY: 'auto' }, children: messages.map((m, i) => (_jsx("div", { style: { display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }, children: _jsx("div", { style: {
                            maxWidth: '80%', padding: '0.5rem 0.75rem', borderRadius: 10,
                            background: m.role === 'user' ? 'rgba(0,51,230,0.25)' : 'rgba(77,120,255,0.08)',
                            border: m.role === 'user' ? '1px solid rgba(0,51,230,0.3)' : '1px solid rgba(77,120,255,0.12)',
                            fontFamily: 'Outfit, sans-serif', fontSize: '0.78rem', color: '#b9cdff', lineHeight: 1.5,
                        }, children: m.text }) }, i))) }), _jsxs("div", { style: { padding: '0.5rem 1rem 0.75rem', display: 'flex', gap: 6 }, children: [_jsx("div", { style: { flex: 1, padding: '0.4rem 0.75rem', borderRadius: 8, background: 'rgba(77,120,255,0.06)', border: '1px solid rgba(77,120,255,0.15)', fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgba(133,168,255,0.4)' }, children: "Your response..." }), _jsx("button", { style: { padding: '0.4rem 0.7rem', borderRadius: 8, background: 'linear-gradient(135deg, #0033e6, #0066ff)', border: 'none', cursor: 'pointer' }, children: _jsxs("svg", { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("line", { x1: "22", y1: "2", x2: "11", y2: "13" }), _jsx("polygon", { points: "22 2 15 22 11 13 2 9 22 2" })] }) })] })] }));
}
function AdminMock() {
    const rows = [
        { name: 'Meridian AI', users: 18, emails: 4210, plan: 'Pro', status: 'active' },
        { name: 'Stackline', users: 7, emails: 1840, plan: 'Starter', status: 'active' },
        { name: 'Vaultex', users: 3, emails: 280, plan: 'Demo', status: 'trial' },
    ];
    return (_jsxs("div", { style: { borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'var(--bg-panel)', backdropFilter: 'blur(12px)', overflow: 'hidden' }, children: [_jsx("div", { style: { padding: '0.75rem 1rem', borderBottom: '1px solid rgba(77,120,255,0.1)' }, children: _jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }, children: "All Workspaces" }) }), _jsxs("table", { style: { width: '100%', borderCollapse: 'collapse', background: 'transparent' }, children: [_jsx("thead", { style: { background: 'transparent' }, children: _jsx("tr", { style: { background: 'rgba(77,120,255,0.04)' }, children: ['Tenant', 'Users', 'Emails', 'Plan', 'Status'].map(h => (_jsx("th", { style: { padding: '0.5rem 0.75rem', textAlign: 'left', fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgba(133,168,255,0.6)', fontWeight: 500, letterSpacing: '0.06em', textTransform: 'uppercase', background: 'transparent' }, children: h }, h))) }) }), _jsx("tbody", { style: { background: 'transparent' }, children: rows.map((r, i) => (_jsxs("tr", { style: { borderTop: '1px solid rgba(77,120,255,0.07)', background: i % 2 === 0 ? 'transparent' : 'rgba(77,120,255,0.03)' }, children: [_jsx("td", { style: { padding: '0.6rem 0.75rem', fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 600, background: 'transparent' }, children: r.name }), _jsx("td", { style: { padding: '0.6rem 0.75rem', fontFamily: 'Share Tech Mono, monospace', fontSize: '0.78rem', color: '#a8bfff', background: 'transparent' }, children: r.users }), _jsx("td", { style: { padding: '0.6rem 0.75rem', fontFamily: 'Share Tech Mono, monospace', fontSize: '0.78rem', color: '#a8bfff', background: 'transparent' }, children: r.emails.toLocaleString() }), _jsx("td", { style: { padding: '0.6rem 0.75rem', background: 'transparent' }, children: _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', padding: '0.15rem 0.5rem', borderRadius: 4, background: r.plan === 'Pro' ? 'rgba(0,51,230,0.2)' : r.plan === 'Demo' ? 'rgba(245,158,11,0.1)' : 'rgba(77,120,255,0.08)', color: r.plan === 'Pro' ? 'var(--text-secondary)' : r.plan === 'Demo' ? '#f59e0b' : '#6b7280' }, children: r.plan }) }), _jsxs("td", { style: { padding: '0.6rem 0.75rem', background: 'transparent' }, children: [_jsx("span", { style: { width: 6, height: 6, borderRadius: '50%', background: r.status === 'active' ? '#22c55e' : '#f59e0b', display: 'inline-block', marginRight: 6 } }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgba(133,168,255,0.7)' }, children: r.status })] })] }, r.name))) })] })] }));
}
// ── Main Page ─────────────────────────────────────────────────────────────────
export function PlatformPage() {
    const navigate = useNavigate();
    useEffect(() => { window.scrollTo(0, 0); }, []);
    return (_jsxs("div", { style: { background: DARK_BG, minHeight: '100vh' }, children: [_jsx(PublicNav, {}), _jsxs("section", { style: { padding: '130px 2rem 5rem', textAlign: 'center' }, children: [_jsxs(Reveal, { children: [_jsx(SectionLabel, { children: "Platform" }), _jsxs("h1", { style: {
                                    fontFamily: 'Outfit, sans-serif', fontWeight: 700,
                                    fontSize: 'clamp(2.5rem, 6vw, 4.25rem)',
                                    color: 'var(--text-primary)', letterSpacing: '-0.03em', lineHeight: 1.08,
                                    marginBottom: '1.25rem',
                                }, children: ["Every tool your sales team", _jsx("br", {}), _jsx("span", { style: { background: 'linear-gradient(135deg, #4d78ff, #00d4ff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }, children: "needs in one neural stack" })] }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: 560, margin: '0 auto', lineHeight: 1.75 }, children: "Neurobound connects AI to every stage of your outbound motion \u2014 from research to email to call coaching \u2014 in a single, secure platform." })] }), _jsx(Reveal, { delay: 150, children: _jsx("div", { style: { display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '2.5rem' }, children: [
                                { val: '< 10s', label: 'prospect research' },
                                { val: '3×', label: 'reply rate improvement' },
                                { val: '100%', label: 'server-side AI calls' },
                                { val: 'SOC 2', label: 'compliant architecture' },
                            ].map(({ val, label }) => (_jsxs("div", { style: { padding: '0.5rem 1.25rem', borderRadius: 999, background: 'rgba(0,51,230,0.08)', border: '1px solid rgba(0,51,230,0.2)', display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("span", { style: { fontFamily: 'Share Tech Mono, monospace', fontSize: '0.9rem', color: '#4d78ff' }, children: val }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: 'var(--text-secondary)' }, children: label })] }, label))) }) })] }), _jsxs("section", { style: { padding: '3rem 2rem 6rem', maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6rem' }, children: [_jsx(FeatureRow, { delay: 0, label: "Generate", title: "Hyper-personalized cold emails in seconds", subtitle: "Neurobound's generation engine analyzes your prospect's role, company signals, and industry triggers, then writes tailored cold emails using battle-tested frameworks. Every draft is different. Every draft is on-brief.", caps: ['SPIN · AIDA · PAS · STAR frameworks', 'Tone & length calibration', 'Signal-aware personalization', 'One-click regeneration', 'Multi-provider AI backbone'], icon: _jsxs("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M12 20h9" }), _jsx("path", { d: "M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" })] }), mockUI: _jsx(GenerateMock, {}) }), _jsx(FeatureRow, { delay: 0, reverse: true, label: "Research", title: "Deep prospect intelligence in under 10 seconds", subtitle: "Stop spending 30 minutes per account. Neurobound surfaces real-time hiring signals, funding events, tech stack changes, and competitive triggers \u2014 ranked by signal strength so you know exactly what to lead with.", caps: ['Real-time signal detection', 'Funding & hiring triggers', 'Tech stack intelligence', 'Strength scoring (High/Med/Low)', 'Signal-to-email auto-linking'], icon: _jsxs("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("circle", { cx: "11", cy: "11", r: "8" }), _jsx("line", { x1: "21", y1: "21", x2: "16.65", y2: "16.65" })] }), mockUI: _jsx(ResearchMock, {}) }), _jsx(FeatureRow, { delay: 0, label: "Train", title: "AI call simulation with real coaching feedback", subtitle: "Your reps practice against an AI buyer calibrated to your ICP \u2014 industry, role, typical objections, even personality. After every session they get a coaching report breaking down what worked, what didn't, and what to say next time.", caps: ['ICP-calibrated AI personas', 'Objection simulation', 'Real-time conversation scoring', 'Post-call coaching reports', 'Custom call scenarios'], icon: _jsx("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: _jsx("path", { d: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.62 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" }) }), mockUI: _jsx(TrainMock, {}) }), _jsx(FeatureRow, { delay: 0, reverse: true, label: "Admin", title: "Full tenant control and usage visibility", subtitle: "Workspace admins get a complete picture of team usage \u2014 emails generated, researches run, calls completed \u2014 plus user management and role-based access. Super admins can provision and monitor all tenants from a single dashboard.", caps: ['Per-tenant usage dashboards', 'User management & roles', 'Demo mode with expiry', 'AI provider configuration', 'Global super-admin view'], icon: _jsxs("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("rect", { x: "3", y: "3", width: "7", height: "7" }), _jsx("rect", { x: "14", y: "3", width: "7", height: "7" }), _jsx("rect", { x: "14", y: "14", width: "7", height: "7" }), _jsx("rect", { x: "3", y: "14", width: "7", height: "7" })] }), mockUI: _jsx(AdminMock, {}) })] }), _jsx("section", { style: { padding: '5rem 2rem 7rem', background: DARKER_BG }, children: _jsxs("div", { style: { maxWidth: 1100, margin: '0 auto' }, children: [_jsx(Reveal, { children: _jsxs("div", { style: { textAlign: 'center', marginBottom: '3.5rem' }, children: [_jsx(SectionLabel, { children: "Security & Infrastructure" }), _jsx("h2", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: 'var(--text-primary)', letterSpacing: '-0.025em' }, children: "Built secure from day one" })] }) }), _jsx("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' }, children: [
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
                            ].map(({ icon, title, body }, i) => (_jsx(Reveal, { delay: i * 60, children: _jsxs("div", { style: { padding: '1.75rem', borderRadius: 16, background: 'rgba(8,16,48,0.5)', border: '1px solid rgba(77,120,255,0.1)', height: '100%' }, children: [_jsx("div", { style: { fontSize: '1.5rem', marginBottom: '0.875rem' }, children: icon }), _jsx("h4", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }, children: title }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.85rem', color: '#b0c8ff', lineHeight: 1.7, margin: 0 }, children: body })] }) }, title))) })] }) }), _jsx("section", { style: { padding: '6rem 2rem', textAlign: 'center' }, children: _jsxs(Reveal, { children: [_jsx("h2", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 3rem)', color: 'var(--text-primary)', letterSpacing: '-0.025em', marginBottom: '1rem' }, children: "See it in your own workspace" }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '1rem', color: 'var(--text-secondary)', marginBottom: '2rem' }, children: "14-day trial, no card, full platform access." }), _jsxs("div", { style: { display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }, children: [_jsx("button", { onClick: () => navigate('/login'), style: {
                                        fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                                        padding: '0.9rem 2.25rem', borderRadius: 12,
                                        background: 'linear-gradient(135deg, #0033e6, #0066ff)',
                                        color: 'white', border: 'none', cursor: 'pointer',
                                        boxShadow: '0 0 40px rgba(0,51,230,0.4)', transition: 'all 0.25s ease',
                                    }, onMouseEnter: e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 0 60px rgba(0,51,230,0.6)'; }, onMouseLeave: e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 0 40px rgba(0,51,230,0.4)'; }, children: "Start free trial" }), _jsx("button", { onClick: () => navigate('/pricing'), style: {
                                        fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '1rem',
                                        padding: '0.9rem 2.25rem', borderRadius: 12,
                                        background: 'rgba(77,120,255,0.08)', color: 'var(--text-secondary)',
                                        border: '1px solid rgba(77,120,255,0.25)', cursor: 'pointer', transition: 'all 0.25s ease',
                                    }, onMouseEnter: e => { e.currentTarget.style.background = 'var(--bg-panel-border)'; e.currentTarget.style.color = 'var(--text-primary)'; }, onMouseLeave: e => { e.currentTarget.style.background = 'rgba(77,120,255,0.08)'; e.currentTarget.style.color = 'var(--text-secondary)'; }, children: "View pricing" })] })] }) }), _jsx(PublicFooter, {}), _jsx("style", { children: `
        * { box-sizing: border-box; }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
        .train-mock-scroll::-webkit-scrollbar { width: 4px; }
        .train-mock-scroll::-webkit-scrollbar-track { background: transparent; }
        .train-mock-scroll::-webkit-scrollbar-thumb { background: rgba(77,120,255,0.25); border-radius: 999px; }
        .train-mock-scroll::-webkit-scrollbar-thumb:hover { background: rgba(77,120,255,0.45); }
        .train-mock-scroll { scrollbar-width: thin; scrollbar-color: rgba(77,120,255,0.25) transparent; }
      ` })] }));
}
