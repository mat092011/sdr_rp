import { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

const HIDE_CHROME_PATHS = ['/', '/landing', '/platform', '/pricing', '/login', '/reset-password', '/accept-invite'];

function UserMenu() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const displayName = user?.user_metadata?.full_name ?? user?.email ?? 'Account';

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
    navigate('/login');
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-sm font-medium transition-colors"
        style={{ background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.2)', color: '#f0f4ff' }}
      >
        <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}>
          {displayName[0].toUpperCase()}
        </div>
        <span className="max-w-[120px] truncate hidden sm:block">{displayName}</span>
        <svg className="w-3 h-3 flex-shrink-0" style={{ color: '#85a8ff' }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="absolute right-0 top-full mt-2 w-48 rounded-xl py-1 z-50"
            style={{ background: 'rgba(8,16,48,0.98)', border: '1px solid rgba(77,120,255,0.2)', backdropFilter: 'blur(16px)' }}
          >
            <button
              onClick={() => { setOpen(false); navigate('/profile'); }}
              className="w-full flex items-center gap-2 px-4 py-2 text-sm transition-colors text-left"
              style={{ color: '#85a8ff' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = '#f0f4ff'; (e.currentTarget as HTMLElement).style.background = 'rgba(77,120,255,0.08)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = '#85a8ff'; (e.currentTarget as HTMLElement).style.background = ''; }}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
              Profile
            </button>
            <div style={{ borderTop: '1px solid rgba(77,120,255,0.12)', margin: '4px 0' }} />
            <button
              onClick={handleSignOut}
              className="w-full flex items-center gap-2 px-4 py-2 text-sm transition-colors text-left"
              style={{ color: '#f87171' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.08)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ''; }}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
              Log out
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function AppHeader() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user || HIDE_CHROME_PATHS.includes(location.pathname)) return null;

  return (
    <nav
      className="px-4 sticky top-0 z-40"
      style={{
        background: 'rgba(3,11,26,0.85)',
        borderBottom: '1px solid rgba(77,120,255,0.15)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between h-14">
        <NavLink to="/landing" className="flex items-center gap-2 flex-shrink-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
          >
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <span className="text-sm font-bold" style={{ color: '#f0f4ff' }}>Neurobound</span>
        </NavLink>
        <UserMenu />
      </div>
    </nav>
  );
}
