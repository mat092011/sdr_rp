import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function ResearchMock() {
    const signals = [
        { label: 'Series B — $42M raised', strength: 'high', ago: '3d ago' },
        { label: 'Hiring 12 SDRs in EU', strength: 'high', ago: '1w ago' },
        { label: 'Migrated to Snowflake', strength: 'med', ago: '2w ago' },
        { label: 'New VP Sales hired', strength: 'med', ago: '3w ago' },
        { label: 'Tech stack: Salesforce, Outreach', strength: 'low', ago: '1mo ago' },
    ];
    const colors = { high: '#00d4ff', med: '#f59e0b', low: '#6b7280' };
    return (_jsxs("div", { style: { borderRadius: 16, border: '1px solid rgba(77,120,255,0.2)', background: 'rgba(8,16,48,0.6)', backdropFilter: 'blur(12px)', overflow: 'hidden' }, children: [_jsxs("div", { style: { padding: '0.875rem 1rem', borderBottom: '1px solid rgba(77,120,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, children: [_jsxs("div", { children: [_jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '0.95rem', color: '#f0f4ff' }, children: "Stackline" }), _jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.72rem', color: '#4d78ff' }, children: "stackline.com \u00B7 340 employees \u00B7 SaaS" })] }), _jsx("div", { style: { fontFamily: 'Share Tech Mono, monospace', fontSize: '0.7rem', color: '#00d4ff', background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 6, padding: '0.2rem 0.5rem' }, children: "HIGH SIGNAL" })] }), _jsx("div", { style: { padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }, children: signals.map(s => (_jsxs("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid rgba(77,120,255,0.06)' }, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("span", { style: { width: 6, height: 6, borderRadius: '50%', background: colors[s.strength], flexShrink: 0, boxShadow: `0 0 6px ${colors[s.strength]}` } }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: '#b9cdff' }, children: s.label })] }), _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.7rem', color: 'rgba(133,168,255,0.4)' }, children: s.ago })] }, s.label))) })] }));
}
