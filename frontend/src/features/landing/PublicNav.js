import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useTenant } from '../../contexts/TenantContext';
const LOGO_SVG = (_jsxs("svg", { width: "18", height: "18", viewBox: "0 0 24 24", fill: "none", stroke: "white", strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("circle", { cx: "12", cy: "12", r: "2" }), _jsx("circle", { cx: "4", cy: "6", r: "2" }), _jsx("circle", { cx: "20", cy: "6", r: "2" }), _jsx("circle", { cx: "4", cy: "18", r: "2" }), _jsx("circle", { cx: "20", cy: "18", r: "2" }), _jsx("line", { x1: "6", y1: "6", x2: "10", y2: "11" }), _jsx("line", { x1: "18", y1: "6", x2: "14", y2: "11" }), _jsx("line", { x1: "6", y1: "18", x2: "10", y2: "13" }), _jsx("line", { x1: "18", y1: "18", x2: "14", y2: "13" })] }));
const NAV_LINKS = [
    { label: 'Platform', href: '/platform' },
    { label: 'Pricing', href: '/pricing' },
];
export function PublicNav() {
    const [scrolled, setScrolled] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);
    const navigate = useNavigate();
    const location = useLocation();
    const { user, signOut } = useAuth();
    const { tenant } = useTenant();
    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 40);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);
    useEffect(() => {
        const onClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, []);
    const handleSignOut = async () => {
        setDropdownOpen(false);
        await signOut();
        navigate('/');
    };
    const displayName = tenant?.name ?? user?.email ?? '';
    return (_jsxs("nav", { style: {
            position: 'fixed',
            top: 0, left: 0, right: 0,
            zIndex: 100,
            padding: '0 2rem',
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: scrolled ? 'var(--bg-base-alpha)' : 'transparent',
            backdropFilter: scrolled ? 'blur(18px)' : 'none',
            borderBottom: scrolled ? '1px solid rgba(77,120,255,0.12)' : '1px solid transparent',
            transition: 'all 0.3s ease',
        }, children: [_jsxs("div", { onClick: () => navigate('/'), style: { display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }, children: [_jsx("div", { style: {
                            width: 34, height: 34, borderRadius: 10,
                            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            boxShadow: '0 0 16px rgba(0,51,230,0.5)',
                            flexShrink: 0,
                        }, children: LOGO_SVG }), _jsx("span", { style: {
                            fontFamily: 'Outfit, sans-serif',
                            fontWeight: 700, fontSize: '1rem',
                            color: 'var(--text-primary)', letterSpacing: '0.01em',
                        }, children: "neurobound" })] }), _jsxs("div", { style: { display: 'flex', gap: '2rem', alignItems: 'center' }, children: [NAV_LINKS.map(({ label, href }) => {
                        const active = location.pathname === href;
                        return (_jsx("a", { onClick: e => { e.preventDefault(); navigate(href); }, href: href, style: {
                                fontFamily: 'Outfit, sans-serif',
                                fontSize: '0.875rem',
                                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                                textDecoration: 'none',
                                transition: 'color 0.2s',
                                cursor: 'pointer',
                                borderBottom: active ? '1px solid rgba(77,120,255,0.5)' : '1px solid transparent',
                                paddingBottom: 2,
                            }, onMouseEnter: e => (e.currentTarget.style.color = 'var(--text-primary)'), onMouseLeave: e => (e.currentTarget.style.color = active ? 'var(--text-primary)' : 'var(--text-secondary)'), children: label }, label));
                    }), user ? (_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: '1rem' }, children: [_jsx(ThemeToggle, {}), _jsx("button", { onClick: () => navigate('/generate'), style: {
                                    fontFamily: 'Outfit, sans-serif', fontWeight: 500, fontSize: '0.875rem',
                                    padding: '0.5rem 1rem', borderRadius: 10,
                                    background: 'rgba(77,120,255,0.12)',
                                    color: 'var(--text-secondary)', border: '1px solid rgba(77,120,255,0.25)', cursor: 'pointer',
                                    transition: 'all 0.2s ease',
                                }, onMouseEnter: e => {
                                    e.currentTarget.style.background = 'rgba(77,120,255,0.22)';
                                    e.currentTarget.style.color = 'var(--text-primary)';
                                }, onMouseLeave: e => {
                                    e.currentTarget.style.background = 'rgba(77,120,255,0.12)';
                                    e.currentTarget.style.color = 'var(--text-secondary)';
                                }, children: "Dashboard" }), _jsxs("div", { ref: dropdownRef, style: { position: 'relative' }, children: [_jsxs("button", { onClick: () => setDropdownOpen(o => !o), style: {
                                            display: 'flex', alignItems: 'center', gap: 8,
                                            fontFamily: 'Outfit, sans-serif', fontWeight: 500, fontSize: '0.875rem',
                                            padding: '0.4rem 0.75rem', borderRadius: 10,
                                            background: dropdownOpen ? 'rgba(77,120,255,0.18)' : 'rgba(255,255,255,0.06)',
                                            color: 'var(--text-primary)', border: '1px solid rgba(77,120,255,0.2)', cursor: 'pointer',
                                            transition: 'all 0.2s ease',
                                            maxWidth: 160,
                                        }, onMouseEnter: e => { if (!dropdownOpen)
                                            e.currentTarget.style.background = 'rgba(77,120,255,0.12)'; }, onMouseLeave: e => { if (!dropdownOpen)
                                            e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }, children: [_jsx("div", { style: {
                                                    width: 22, height: 22, borderRadius: '50%',
                                                    background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    fontSize: '0.65rem', fontWeight: 700, color: 'white', flexShrink: 0,
                                                }, children: displayName.charAt(0).toUpperCase() }), _jsx("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: displayName }), _jsx("svg", { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.5", style: { flexShrink: 0, transform: dropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }, children: _jsx("polyline", { points: "6 9 12 15 18 9" }) })] }), dropdownOpen && (_jsxs("div", { style: {
                                            position: 'absolute', top: 'calc(100% + 8px)', right: 0,
                                            minWidth: 180, borderRadius: 12,
                                            background: 'var(--bg-dropdown)',
                                            border: '1px solid rgba(77,120,255,0.18)',
                                            boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                                            overflow: 'hidden',
                                            animation: 'fadeIn 0.15s ease',
                                        }, children: [_jsxs("div", { style: { padding: '0.6rem 1rem', borderBottom: '1px solid rgba(77,120,255,0.1)' }, children: [_jsx("div", { style: { fontSize: '0.7rem', color: '#5577cc', fontFamily: 'Outfit, sans-serif' }, children: "Signed in as" }), _jsx("div", { style: {
                                                            fontSize: '0.8rem', color: '#c8d8ff', fontFamily: 'Outfit, sans-serif',
                                                            fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                                        }, children: user.email })] }), _jsx("button", { onClick: () => { setDropdownOpen(false); navigate('/generate'); }, style: dropdownItemStyle, onMouseEnter: e => e.currentTarget.style.background = 'rgba(77,120,255,0.1)', onMouseLeave: e => e.currentTarget.style.background = 'transparent', children: "Dashboard" }), _jsx("button", { onClick: () => { setDropdownOpen(false); navigate('/profile'); }, style: dropdownItemStyle, onMouseEnter: e => e.currentTarget.style.background = 'rgba(77,120,255,0.1)', onMouseLeave: e => e.currentTarget.style.background = 'transparent', children: "Profile" }), _jsx("button", { onClick: handleSignOut, style: { ...dropdownItemStyle, color: '#ff7878' }, onMouseEnter: e => e.currentTarget.style.background = 'rgba(255,80,80,0.08)', onMouseLeave: e => e.currentTarget.style.background = 'transparent', children: "Sign out" })] }))] })] })) : (_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: '1rem' }, children: [_jsx(ThemeToggle, {}), _jsx("button", { onClick: () => navigate('/login'), style: {
                                    fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '0.875rem',
                                    padding: '0.5rem 1.25rem', borderRadius: 10,
                                    background: 'linear-gradient(135deg, #0033e6, #0055ff)',
                                    color: 'white', border: 'none', cursor: 'pointer',
                                    boxShadow: '0 0 20px rgba(0,51,230,0.35)',
                                    transition: 'all 0.2s ease',
                                }, onMouseEnter: e => {
                                    e.currentTarget.style.boxShadow = '0 0 30px rgba(0,51,230,0.6)';
                                    e.currentTarget.style.transform = 'translateY(-1px)';
                                }, onMouseLeave: e => {
                                    e.currentTarget.style.boxShadow = '0 0 20px rgba(0,51,230,0.35)';
                                    e.currentTarget.style.transform = 'none';
                                }, children: "Get Started" })] }))] })] }));
}
const dropdownItemStyle = {
    display: 'block', width: '100%', textAlign: 'left',
    padding: '0.6rem 1rem', background: 'transparent', border: 'none',
    color: '#c8d8ff', fontFamily: 'Outfit, sans-serif', fontSize: '0.875rem',
    cursor: 'pointer', transition: 'background 0.15s',
};
