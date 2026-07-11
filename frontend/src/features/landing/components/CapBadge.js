import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function CapBadge({ children }) {
    return (_jsxs("span", { style: {
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '0.3rem 0.75rem', borderRadius: 999,
            background: 'rgba(0,51,230,0.1)', border: '1px solid rgba(0,51,230,0.2)',
            fontFamily: 'Outfit, sans-serif', fontSize: '0.8rem', color: '#85a8ff',
        }, children: [_jsx("span", { style: { width: 5, height: 5, borderRadius: '50%', background: '#00d4ff', flexShrink: 0 } }), children] }));
}
