import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Reveal } from './Reveal';
import { Counter } from './Counter';
export function StatsSection() {
    return (_jsx("section", { style: { padding: '6rem 2rem', maxWidth: 1100, margin: '0 auto' }, children: _jsx("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem' }, children: [
                { val: 847, suffix: '+', label: 'Companies onboarded' },
                { val: 2.4, suffix: 'M+', label: 'Emails generated', prefix: '' },
                { val: 94, suffix: '%', label: 'Satisfaction rate' },
                { val: 320, suffix: '%', label: 'Average reply rate lift' },
            ].map(({ val, suffix, label }) => (_jsx(Reveal, { children: _jsxs("div", { style: { textAlign: 'center', padding: '2rem 1rem', borderRadius: 16, background: 'rgba(8,16,48,0.4)', border: '1px solid rgba(77,120,255,0.1)' }, children: [_jsx("div", { style: { fontFamily: 'Share Tech Mono, monospace', fontSize: 'clamp(2rem, 5vw, 3rem)', fontWeight: 400, color: '#4d78ff', marginBottom: '0.5rem', letterSpacing: '-0.02em' }, children: _jsx(Counter, { target: val, suffix: suffix }) }), _jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.875rem', color: '#85a8ff' }, children: label })] }) }, label))) }) }));
}
