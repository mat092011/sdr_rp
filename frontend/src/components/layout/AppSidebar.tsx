import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { useSidebar } from '../../contexts/SidebarContext';
import { useMediaQuery, MD_BREAKPOINT } from '../../hooks/useMediaQuery';
import { hasRole, ROLES } from '../../lib/roles';
import { DEMO_BANNER_HEIGHT } from '../DemoBanner';

const HIDE_CHROME_PATHS = ['/', '/landing', '/platform', '/pricing', '/login', '/reset-password', '/accept-invite'];

const SIDEBAR_ITEMS: { to: string; key: string; icon: React.ReactNode }[] = [
  { to: '/dashboard', key: 'sidebar.dashboard', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg> },
  { to: '/agents', key: 'sidebar.agents', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg> },
  { to: '/train', key: 'sidebar.train', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg> },
  { to: '/teleprompter', key: 'sidebar.teleprompter', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 11a7 7 0 01-14 0m7 7v3m-4 0h8M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3z" /></svg> },
  { to: '/generate', key: 'sidebar.generate', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg> },
  { to: '/campaigns', key: 'sidebar.campaigns', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg> },
  { to: '/research', key: 'sidebar.research', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg> },
  { to: '/reports', key: 'sidebar.reports', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg> },
  { to: '/profile', key: 'sidebar.profile', icon: <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg> },
];

function SidebarNavLink({ to, label, icon, collapsed, onNavigate }: { to: string; label: string; icon: React.ReactNode; collapsed: boolean; onNavigate?: () => void }) {
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl text-sm font-medium transition-all ${
          collapsed ? 'px-2 py-2 justify-center' : 'px-3 py-2'
        } ${isActive ? 'text-content-primary' : 'text-content-muted hover:text-content-primary hover:bg-brand-400/[8%]'}`
      }
      style={({ isActive }) =>
        isActive
          ? { background: 'rgb(var(--brand-600-rgb) / 0.22)', border: '1px solid rgb(var(--accent-rgb) / 0.3)' }
          : { border: '1px solid transparent' }
      }
    >
      {icon}
      {!collapsed && label}
    </NavLink>
  );
}

export function AppSidebar() {
  const { t } = useTranslation('common');
  const { user } = useAuth();
  const { role, isDemo } = useTenant();
  const location = useLocation();
  const { collapsed, toggle, mobileOpen, closeMobile } = useSidebar();
  const isDesktop = useMediaQuery(MD_BREAKPOINT);

  // On mobile the drawer shows the full sidebar (never collapsed visually)
  const effectiveCollapsed = isDesktop ? collapsed : false;

  // Close drawer when navigating
  useEffect(() => {
    if (mobileOpen) closeMobile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Close drawer when crossing into desktop
  useEffect(() => {
    if (isDesktop && mobileOpen) closeMobile();
  }, [isDesktop, mobileOpen, closeMobile]);

  // Lock body scroll while drawer is open
  useEffect(() => {
    if (!mobileOpen || isDesktop) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen, isDesktop]);

  // Close on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMobile();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, closeMobile]);

  if (!user || HIDE_CHROME_PATHS.includes(location.pathname)) return null;

  const isAdmin = hasRole(role, ROLES.ADMIN);
  const isSuperAdmin = hasRole(role, ROLES.SUPERADMIN);
  const onDashboard = location.pathname === '/dashboard';

  const desktopWidth = collapsed ? '3.5rem' : '13rem';
  const mobileWidth = '17rem';

  return (
    <>
      {/* Backdrop — mobile only */}
      <div
        onClick={closeMobile}
        aria-hidden="true"
        className="fixed inset-0 z-30 md:hidden transition-opacity duration-200"
        style={{
          background: 'rgba(0,0,0,0.55)',
          opacity: mobileOpen ? 1 : 0,
          pointerEvents: mobileOpen ? 'auto' : 'none',
        }}
      />

      <aside
        role={isDesktop ? undefined : 'dialog'}
        aria-modal={isDesktop ? undefined : mobileOpen}
        aria-label="Navigation"
        aria-hidden={isDesktop ? undefined : !mobileOpen}
        className="fixed left-0 bottom-0 flex flex-col py-4 overflow-y-auto z-40 transition-all duration-200"
        style={{
          top: isDemo ? 64 + DEMO_BANNER_HEIGHT : 64,
          width: isDesktop ? desktopWidth : mobileWidth,
          background: 'rgb(var(--surface-page) / 0.95)',
          borderRight: '1px solid rgb(var(--brand-rgb) / 0.12)',
          backdropFilter: 'blur(16px)',
          transform: isDesktop ? undefined : `translateX(${mobileOpen ? '0' : '-100%'})`,
        }}
      >
        <div className={`flex flex-col flex-1 ${effectiveCollapsed ? 'px-1' : 'px-3'}`}>
          {!onDashboard && !effectiveCollapsed && (
            <>
              <NavLink
                to="/dashboard"
                onClick={closeMobile}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium mb-2 transition-colors"
                style={{ color: 'rgb(var(--text-muted))', border: '1px solid rgb(var(--brand-rgb) / 0.15)', background: 'rgb(var(--brand-rgb) / 0.06)' }}
              >
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                {t('sidebar.backToDashboard')}
              </NavLink>
              <div className="mb-2 mx-1" style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.10)' }} />
            </>
          )}
          {!onDashboard && effectiveCollapsed && (
            <NavLink
              to="/dashboard"
              title={t('sidebar.backToDashboard')}
              className="flex items-center justify-center py-2 rounded-xl mb-2 transition-colors"
              style={{ color: 'rgb(var(--text-muted))', border: '1px solid rgb(var(--brand-rgb) / 0.15)', background: 'rgb(var(--brand-rgb) / 0.06)' }}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            </NavLink>
          )}

          <nav className="flex flex-col gap-1">
            {SIDEBAR_ITEMS.map((item) => (
              <SidebarNavLink key={item.to} to={item.to} label={t(item.key)} icon={item.icon} collapsed={effectiveCollapsed} onNavigate={closeMobile} />
            ))}
          </nav>

          {isAdmin && (
            <>
              <div className="my-3 mx-1" style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)' }} />
              {!effectiveCollapsed && <p className="text-[10px] font-semibold uppercase tracking-widest px-3 mb-1" style={{ color: '#4d78ff' }}>{t('sidebar.adminSectionLabel')}</p>}
              <nav className="flex flex-col gap-1">
                <SidebarNavLink collapsed={effectiveCollapsed} onNavigate={closeMobile} to="/admin" label={t('sidebar.teamAdmin')} icon={<svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>} />
              </nav>
            </>
          )}

          {isSuperAdmin && (
            <>
              <div className="my-3 mx-1" style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)' }} />
              {!effectiveCollapsed && <p className="text-[10px] font-semibold uppercase tracking-widest px-3 mb-1" style={{ color: '#a78bfa' }}>{t('sidebar.superAdminSectionLabel')}</p>}
              <nav className="flex flex-col gap-1">
                <SidebarNavLink collapsed={effectiveCollapsed} onNavigate={closeMobile} to="/superadmin" label={t('sidebar.superAdmin')} icon={<svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" /></svg>} />
              </nav>
            </>
          )}
        </div>

        {/* Collapse toggle — desktop only */}
        {isDesktop && (
          <div className={`mt-auto pt-3 ${effectiveCollapsed ? 'px-1' : 'px-3'}`} style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.10)' }}>
            <button
              onClick={toggle}
              title={collapsed ? t('sidebar.expand') : t('sidebar.collapseHint')}
              className={`w-full flex items-center rounded-xl py-2 text-sm transition-colors hover:bg-[rgb(var(--brand-rgb) / 0.08)] ${effectiveCollapsed ? 'justify-center px-2' : 'gap-3 px-3'}`}
              style={{ color: 'rgb(var(--text-muted))', border: '1px solid transparent' }}
            >
              <svg className="w-4 h-4 flex-shrink-0 transition-transform duration-200" style={{ transform: collapsed ? 'rotate(180deg)' : undefined }} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
              </svg>
              {!effectiveCollapsed && <span>{t('sidebar.collapse')}</span>}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
