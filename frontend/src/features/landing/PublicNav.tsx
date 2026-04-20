import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const LOGO_SVG = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="2" /><circle cx="4" cy="6" r="2" /><circle cx="20" cy="6" r="2" />
    <circle cx="4" cy="18" r="2" /><circle cx="20" cy="18" r="2" />
    <line x1="6" y1="6" x2="10" y2="11" /><line x1="18" y1="6" x2="14" y2="11" />
    <line x1="6" y1="18" x2="10" y2="13" /><line x1="18" y1="18" x2="14" y2="13" />
  </svg>
);

const NAV_LINKS = [
  { label: 'Platform', href: '/platform' },
  { label: 'Pricing', href: '/pricing' },
];

export function PublicNav() {
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <nav
      style={{
        position: 'fixed',
        top: 0, left: 0, right: 0,
        zIndex: 100,
        padding: '0 2rem',
        height: 64,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: scrolled ? 'rgba(3,11,26,0.92)' : 'transparent',
        backdropFilter: scrolled ? 'blur(18px)' : 'none',
        borderBottom: scrolled ? '1px solid rgba(77,120,255,0.12)' : '1px solid transparent',
        transition: 'all 0.3s ease',
      }}
    >
      {/* Logo */}
      <div
        onClick={() => navigate('/')}
        style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
      >
        <div style={{
          width: 34, height: 34, borderRadius: 10,
          background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 16px rgba(0,51,230,0.5)',
          flexShrink: 0,
        }}>
          {LOGO_SVG}
        </div>
        <span style={{
          fontFamily: 'Outfit, sans-serif',
          fontWeight: 700, fontSize: '1rem',
          color: '#f0f4ff', letterSpacing: '0.01em',
        }}>
          neurobound
        </span>
      </div>

      {/* Links + CTA */}
      <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
        {NAV_LINKS.map(({ label, href }) => {
          const active = location.pathname === href;
          return (
            <a
              key={label}
              onClick={e => { e.preventDefault(); navigate(href); }}
              href={href}
              style={{
                fontFamily: 'Outfit, sans-serif',
                fontSize: '0.875rem',
                color: active ? '#f0f4ff' : '#85a8ff',
                textDecoration: 'none',
                transition: 'color 0.2s',
                cursor: 'pointer',
                borderBottom: active ? '1px solid rgba(77,120,255,0.5)' : '1px solid transparent',
                paddingBottom: 2,
              }}
              onMouseEnter={e => (e.currentTarget.style.color = '#f0f4ff')}
              onMouseLeave={e => (e.currentTarget.style.color = active ? '#f0f4ff' : '#85a8ff')}
            >
              {label}
            </a>
          );
        })}
        <button
          onClick={() => navigate('/login')}
          style={{
            fontFamily: 'Outfit, sans-serif', fontWeight: 600, fontSize: '0.875rem',
            padding: '0.5rem 1.25rem', borderRadius: 10,
            background: 'linear-gradient(135deg, #0033e6, #0055ff)',
            color: 'white', border: 'none', cursor: 'pointer',
            boxShadow: '0 0 20px rgba(0,51,230,0.35)',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(0,51,230,0.6)';
            (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLElement).style.boxShadow = '0 0 20px rgba(0,51,230,0.35)';
            (e.currentTarget as HTMLElement).style.transform = 'none';
          }}
        >
          Get Started
        </button>
      </div>
    </nav>
  );
}
