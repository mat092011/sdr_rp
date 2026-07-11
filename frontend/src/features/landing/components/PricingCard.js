import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Reveal } from './Reveal';
const CHECK = (_jsx("svg", { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "#00d4ff", strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round", children: _jsx("polyline", { points: "20 6 9 17 4 12" }) }));
const CROSS = (_jsxs("svg", { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "rgba(133,168,255,0.25)", strokeWidth: "2", strokeLinecap: "round", children: [_jsx("line", { x1: "18", y1: "6", x2: "6", y2: "18" }), _jsx("line", { x1: "6", y1: "6", x2: "18", y2: "18" })] }));
export function PricingCard({ plan, delay, onCtaClick }) {
    return (_jsx(Reveal, { delay: delay, children: _jsxs("div", { style: {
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
            }, children: [plan.badge && (_jsx("div", { style: {
                        position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)',
                        background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                        color: 'white', fontSize: '0.72rem', fontFamily: 'Outfit, sans-serif',
                        fontWeight: 600, padding: '0.25rem 0.9rem', borderRadius: 999,
                        letterSpacing: '0.06em', textTransform: 'uppercase',
                        boxShadow: '0 0 20px rgba(0,51,230,0.4)',
                        whiteSpace: 'nowrap',
                    }, children: plan.badge })), _jsxs("div", { style: { marginBottom: '1.5rem' }, children: [_jsx("div", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.1rem', color: '#f0f4ff', marginBottom: '0.4rem' }, children: plan.name }), _jsxs("div", { style: { display: 'flex', alignItems: 'baseline', gap: 4, marginBottom: '0.75rem' }, children: [_jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '2.75rem', color: '#f0f4ff', letterSpacing: '-0.03em' }, children: plan.price }), plan.period && (_jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: '#85a8ff' }, children: plan.period }))] }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.85rem', color: '#b0c8ff', lineHeight: 1.6, margin: 0 }, children: plan.description })] }), _jsx("button", { onClick: onCtaClick, style: {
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
                    }, onMouseEnter: e => {
                        const el = e.currentTarget;
                        el.style.transform = 'translateY(-2px)';
                        if (plan.highlight)
                            el.style.boxShadow = '0 0 50px rgba(0,51,230,0.5)';
                        else {
                            el.style.background = 'rgba(77,120,255,0.18)';
                            el.style.color = '#f0f4ff';
                        }
                    }, onMouseLeave: e => {
                        const el = e.currentTarget;
                        el.style.transform = 'none';
                        if (plan.highlight)
                            el.style.boxShadow = '0 0 30px rgba(0,51,230,0.35)';
                        else {
                            el.style.background = 'rgba(77,120,255,0.1)';
                            el.style.color = '#85a8ff';
                        }
                    }, children: plan.cta }), _jsx("div", { style: { display: 'flex', flexDirection: 'column', gap: '0.65rem' }, children: plan.features.map(f => (_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 10 }, children: [_jsx("span", { style: { flexShrink: 0 }, children: f.included ? CHECK : CROSS }), _jsxs("span", { style: {
                                    fontFamily: 'Outfit, sans-serif', fontSize: '0.85rem',
                                    color: f.included ? '#d0e0ff' : 'rgba(133,168,255,0.45)',
                                }, children: [f.label, f.note && _jsxs("span", { style: { color: 'rgba(133,168,255,0.45)', fontSize: '0.78rem', marginLeft: 6 }, children: ["(", f.note, ")"] })] })] }, f.label))) })] }) }));
}
