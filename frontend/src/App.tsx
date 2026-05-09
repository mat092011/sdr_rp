import { useState } from 'react';
import { Routes, Route, Navigate, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TenantProvider, useTenant } from './contexts/TenantContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RoleRoute } from './components/RoleRoute';
import { DemoBanner } from './components/DemoBanner';
import { ROLES, hasRole } from './lib/roles';
import type { UserRole } from './types';
import { UpgradeModal } from './components/UpgradeModal';
import { LoginPage } from './features/auth/LoginPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { AcceptInvitePage } from './features/auth/AcceptInvitePage';
import { GeneratePage } from './features/generate/GeneratePage';
import { ResearchPage } from './features/research/ResearchPage';
import { TrainPage } from './features/train/TrainPage';
import { ReportPage } from './features/report/ReportPage';
import { CallHistoryPage } from './features/report/CallHistoryPage';
import { TenantAdminPage } from './features/admin/TenantAdminPage';
import { SuperAdminPage } from './features/admin/SuperAdminPage';
import { LandingPage } from './features/landing/LandingPage';
import { PricingPage } from './features/landing/PricingPage';
import { PlatformPage } from './features/landing/PlatformPage';
import { ProfilePage } from './features/profile/ProfilePage';
import { CampaignsPage } from './features/campaigns/CampaignsPage';
import { CampaignChatPage } from './features/campaigns/CampaignChatPage';
import { CampaignDetailPage } from './features/campaigns/CampaignDetailPage';
import { DashboardPage } from './features/dashboard/DashboardPage';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

type ProtectedRouteConfig = {
  path: string;
  element: React.ReactNode;
  minRole?: UserRole;
};

const PROTECTED_ROUTES: ProtectedRouteConfig[] = [
  { path: '/dashboard', element: <DashboardPage /> },
  { path: '/campaigns', element: <CampaignsPage /> },
  { path: '/campaigns/:id/chat', element: <CampaignChatPage /> },
  { path: '/campaigns/:id', element: <CampaignDetailPage /> },
  { path: '/generate', element: <GeneratePage /> },
  { path: '/research', element: <ResearchPage /> },
  { path: '/train', element: <TrainPage /> },
  { path: '/report', element: <ReportPage /> },
  { path: '/reports', element: <CallHistoryPage /> },
  { path: '/profile', element: <ProfilePage /> },
  { path: '/admin', element: <TenantAdminPage />, minRole: ROLES.ADMIN },
  { path: '/superadmin', element: <SuperAdminPage />, minRole: ROLES.SUPERADMIN },
];

const HIDE_CHROME_PATHS = ['/', '/platform', '/pricing', '/login', '/reset-password', '/accept-invite'];

const SIDEBAR_MAIN = [
  { to: '/dashboard', label: 'Dashboard', icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg> },
  { to: '/train', label: 'Train', icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg> },
  { to: '/generate', label: 'Generate', icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg> },
  { to: '/campaigns', label: 'Campaigns', icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg> },
  { to: '/research', label: 'Research', icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg> },
  { to: '/reports', label: 'Reports', icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg> },
  { to: '/profile', label: 'Profile', icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg> },
];

function SidebarNavLink({ to, label, icon }: { to: string; label: string; icon: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
          isActive ? 'text-[#f0f4ff]' : 'text-[#85a8ff] hover:text-[#f0f4ff] hover:bg-[rgba(77,120,255,0.08)]'
        }`
      }
      style={({ isActive }) =>
        isActive
          ? { background: 'rgba(0,51,230,0.22)', border: '1px solid rgba(0,120,255,0.3)' }
          : { border: '1px solid transparent' }
      }
    >
      {icon}
      {label}
    </NavLink>
  );
}

function AppSidebar() {
  const { user } = useAuth();
  const { role } = useTenant();
  const location = useLocation();

  if (!user || HIDE_CHROME_PATHS.includes(location.pathname)) return null;

  const isAdmin = hasRole(role, ROLES.ADMIN);
  const isSuperAdmin = hasRole(role, ROLES.SUPERADMIN);

  const onDashboard = location.pathname === '/dashboard';

  return (
    <aside
      className="fixed left-0 top-14 bottom-0 w-52 flex flex-col py-4 px-3 overflow-y-auto z-30"
      style={{
        background: 'rgba(3,11,26,0.95)',
        borderRight: '1px solid rgba(77,120,255,0.12)',
        backdropFilter: 'blur(16px)',
      }}
    >
      {!onDashboard && (
        <>
          <NavLink
            to="/dashboard"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium mb-2 transition-colors"
            style={{ color: '#85a8ff', border: '1px solid rgba(77,120,255,0.15)', background: 'rgba(77,120,255,0.06)' }}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            Back to Dashboard
          </NavLink>
          <div className="mb-2 mx-1" style={{ borderTop: '1px solid rgba(77,120,255,0.10)' }} />
        </>
      )}
      <nav className="flex flex-col gap-1">
        {SIDEBAR_MAIN.map((item) => (
          <SidebarNavLink key={item.to} {...item} />
        ))}
      </nav>

      {isAdmin && (
        <>
          <div className="my-3 mx-1" style={{ borderTop: '1px solid rgba(77,120,255,0.12)' }} />
          <p className="text-[10px] font-semibold uppercase tracking-widest px-3 mb-1" style={{ color: '#4d78ff' }}>Admin</p>
          <nav className="flex flex-col gap-1">
            <SidebarNavLink to="/admin" label="Team Admin" icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>} />
          </nav>
        </>
      )}

      {isSuperAdmin && (
        <>
          <div className="my-3 mx-1" style={{ borderTop: '1px solid rgba(77,120,255,0.12)' }} />
          <p className="text-[10px] font-semibold uppercase tracking-widest px-3 mb-1" style={{ color: '#a78bfa' }}>Super Admin</p>
          <nav className="flex flex-col gap-1">
            <SidebarNavLink to="/superadmin" label="Super Admin" icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" /></svg>} />
          </nav>
        </>
      )}
    </aside>
  );
}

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

function AppHeader() {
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
        <NavLink to="/" className="flex items-center gap-2 flex-shrink-0">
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

function AppShell() {
  const { session } = useAuth();
  const { user } = useAuth();
  const location = useLocation();
  const hasSidebar = !!user && !HIDE_CHROME_PATHS.includes(location.pathname);

  return (
    <div style={{ background: '#030b1a', minHeight: '100vh' }}>
      <DemoBanner />
      <AppHeader />
      <AppSidebar />
      <main style={{ paddingLeft: hasSidebar ? '13rem' : undefined }}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route path="/" element={session ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
          <Route path="/platform" element={<PlatformPage />} />
          <Route path="/pricing" element={<PricingPage />} />

          {PROTECTED_ROUTES.map(({ path, element, minRole }) => (
            <Route
              key={path}
              path={path}
              element={
                <ProtectedRoute>
                  {minRole ? <RoleRoute minRole={minRole}>{element}</RoleRoute> : element}
                </ProtectedRoute>
              }
            />
          ))}

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <UpgradeModal />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TenantProvider>
          <AppShell />
        </TenantProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
