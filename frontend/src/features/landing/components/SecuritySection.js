import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Reveal } from './Reveal';
import { SectionLabel } from './SectionLabel';
const DARKER_BG = '#020710';
export function SecuritySection() {
    return (_jsx("section", { style: { padding: '5rem 2rem 7rem', background: DARKER_BG }, children: _jsxs("div", { style: { maxWidth: 1100, margin: '0 auto' }, children: [_jsx(Reveal, { children: _jsxs("div", { style: { textAlign: 'center', marginBottom: '3.5rem' }, children: [_jsx(SectionLabel, { children: "Security & Infrastructure" }), _jsx("h2", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: 'clamp(1.75rem, 4vw, 2.75rem)', color: '#f0f4ff', letterSpacing: '-0.025em' }, children: "Built secure from day one" })] }) }), _jsx("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' }, children: [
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
                    ].map(({ icon, title, body }, i) => (_jsx(Reveal, { delay: i * 60, children: _jsxs("div", { style: { padding: '1.75rem', borderRadius: 16, background: 'rgba(8,16,48,0.5)', border: '1px solid rgba(77,120,255,0.1)', height: '100%' }, children: [_jsx("div", { style: { fontSize: '1.5rem', marginBottom: '0.875rem' }, children: icon }), _jsx("h4", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1rem', color: '#f0f4ff', marginBottom: '0.5rem' }, children: title }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.85rem', color: '#b0c8ff', lineHeight: 1.7, margin: 0 }, children: body })] }) }, title))) })] }) }));
}
