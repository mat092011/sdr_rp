import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Reveal } from './Reveal';
export function FeatureCard({ icon, title, description, capabilities, delay, }) {
    const [hovered, setHovered] = useState(false);
    return (_jsx(Reveal, { delay: delay, children: _jsxs("div", { onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false), style: {
                background: hovered
                    ? 'linear-gradient(135deg, rgba(0,51,230,0.18) 0%, rgba(0,180,255,0.08) 100%)'
                    : 'rgba(8, 16, 48, 0.6)',
                border: hovered ? '1px solid rgba(0,120,255,0.5)' : '1px solid rgba(77,120,255,0.15)',
                backdropFilter: 'blur(16px)',
                borderRadius: '20px',
                padding: '2rem',
                transition: 'all 0.35s ease',
                transform: hovered ? 'translateY(-4px)' : 'none',
                boxShadow: hovered ? '0 20px 60px rgba(0,51,230,0.2)' : '0 4px 20px rgba(0,0,0,0.3)',
            }, children: [_jsx("div", { style: {
                        width: 48,
                        height: 48,
                        borderRadius: 12,
                        background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: '1.25rem',
                        boxShadow: '0 4px 20px rgba(0,51,230,0.4)',
                    }, children: icon }), _jsx("h3", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '1.25rem', fontWeight: 700, color: '#f0f4ff', marginBottom: '0.5rem' }, children: title }), _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', color: '#85a8ff', lineHeight: 1.6, marginBottom: '1.25rem' }, children: description }), _jsx("ul", { style: { listStyle: 'none', padding: 0, margin: 0 }, children: capabilities.map(cap => (_jsxs("li", { style: { display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'Outfit, sans-serif', fontSize: '0.825rem', color: '#b9cdff', marginBottom: '0.4rem' }, children: [_jsx("span", { style: { width: 6, height: 6, borderRadius: '50%', background: 'linear-gradient(135deg, #0033e6, #00d4ff)', flexShrink: 0 } }), cap] }, cap))) })] }) }));
}
