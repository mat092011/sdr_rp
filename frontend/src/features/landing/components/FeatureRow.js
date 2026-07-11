import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Reveal } from './Reveal';
import { CapBadge } from './CapBadge';
export function FeatureRow({ icon, label, title, subtitle, caps, mockUI, reverse = false, delay = 0, }) {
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
                                color: '#f0f4ff', letterSpacing: '-0.025em', lineHeight: 1.15,
                                marginBottom: '1rem',
                            }, children: title }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.95rem', color: '#b0c8ff', lineHeight: 1.75, marginBottom: '1.5rem' }, children: subtitle }), _jsx("div", { style: { display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }, children: caps.map(c => _jsx(CapBadge, { children: c }, c)) })] }), _jsx("div", { style: { direction: 'ltr' }, children: mockUI })] }) }));
}
