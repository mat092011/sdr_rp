import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Reveal } from './Reveal';
const DARK_BG = '#030b1a';
export function FAQItem({ q, a, delay }) {
    const [open, setOpen] = useState(false);
    return (_jsx(Reveal, { delay: delay, children: _jsxs("div", { style: { background: DARK_BG, cursor: 'pointer', transition: 'background 0.2s' }, onClick: () => setOpen(v => !v), onMouseEnter: e => (e.currentTarget.style.background = 'rgba(8,20,60,0.9)'), onMouseLeave: e => (e.currentTarget.style.background = DARK_BG), children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem 1.5rem', gap: 16 }, children: [_jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '0.95rem', color: '#f0f4ff' }, children: q }), _jsx("span", { style: { color: '#4d78ff', fontSize: '1.25rem', flexShrink: 0, transform: open ? 'rotate(45deg)' : 'none', transition: 'transform 0.2s', lineHeight: 1 }, children: "+" })] }), open && (_jsx("div", { style: { padding: '0 1.5rem 1.25rem' }, children: _jsx("p", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.875rem', color: '#b0c8ff', lineHeight: 1.75, margin: 0 }, children: a }) }))] }) }));
}
