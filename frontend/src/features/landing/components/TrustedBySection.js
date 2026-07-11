import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const DARKER_BG = '#020710';
export function TrustedBySection() {
    return (_jsxs("section", { style: { background: DARKER_BG, padding: '2.5rem 0', borderTop: '1px solid rgba(77,120,255,0.08)', borderBottom: '1px solid rgba(77,120,255,0.08)', overflow: 'hidden' }, children: [_jsx("div", { style: { textAlign: 'center', marginBottom: '1.5rem' }, children: _jsx("span", { style: { fontFamily: 'Outfit, sans-serif', fontSize: '0.75rem', color: 'rgba(133,168,255,0.45)', letterSpacing: '0.15em', textTransform: 'uppercase' }, children: "Trusted by forward-thinking sales teams" }) }), _jsx("div", { style: { display: 'flex', gap: '4rem', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', padding: '0 2rem' }, children: ['Meridian AI', 'Stackline', 'Vaultex', 'Orbis Labs', 'Crescent IO', 'Nexlayer'].map(name => (_jsx("span", { style: {
                        fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.05rem',
                        color: 'rgba(133,168,255,0.28)',
                        letterSpacing: '-0.01em',
                        transition: 'color 0.2s',
                    }, onMouseEnter: e => (e.currentTarget.style.color = 'rgba(133,168,255,0.6)'), onMouseLeave: e => (e.currentTarget.style.color = 'rgba(133,168,255,0.28)'), children: name }, name))) })] }));
}
