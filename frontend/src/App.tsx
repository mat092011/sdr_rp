import { Routes, Route, Navigate, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TenantProvider, useTenant } from './contexts/TenantContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ThemeToggle } from './components/ThemeToggle';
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

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});


// --- Route config ---

const PUBLIC_ROUTES = ['/', '/platform', '/pricing'];

const NAV_LINKS = [
  { to: '/campaigns', label: 'Campaigns' },
  { to: '/generate', label: 'Generate' },
  { to: '/research', label: 'Research' },
  { to: '/train', label: 'Train' },
  { to: '/reports', label: 'Reports' },
];

type ProtectedRouteConfig = {
  path: string;
  element: React.ReactNode;
  minRole?: UserRole;
};

const PROTECTED_ROUTES: ProtectedRouteConfig[] = [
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

// --- Helpers ---

const navCls = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
    isActive
      ? 'bg-[rgba(0,51,230,0.25)] text-theme-text'
      : 'text-theme-secondary hover:text-theme-text hover:bg-theme-alpha-10'
  }`;

const superAdminCls = ({ isActive }: { isActive: boolean }) =>
  `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
    isActive
      ? 'bg-[rgba(77,0,200,0.3)] text-theme-text'
      : 'text-theme-secondary hover:text-theme-text hover:bg-theme-alpha-10'
  }`;

const mobileNavCls = ({ isActive }: { isActive: boolean }) =>
  `flex-1 py-1.5 rounded-lg text-xs font-medium text-center transition-colors ${
    isActive ? 'bg-[rgba(0,51,230,0.25)] text-theme-text' : 'text-theme-secondary hover:text-theme-text'
  }`;

const profileCls = ({ isActive }: { isActive: boolean }) =>
  `text-xs font-medium px-2 py-1 rounded transition-colors ${
    isActive
      ? 'text-theme-text bg-[rgba(0,51,230,0.25)]'
      : 'text-theme-secondary hover:text-theme-text hover:bg-theme-alpha-10'
  }`;

// --- NavBar ---

function NavBar() {
  const { user, signOut } = useAuth();
  const { tenant, role } = useTenant();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user || PUBLIC_ROUTES.includes(location.pathname)) return null;

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <nav
      style={{
        background: 'var(--bg-base-alpha)',
        borderBottom: '1px solid rgba(77, 120, 255, 0.15)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
      className="px-4 sticky top-0 z-40"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between h-14">
        {/* Logo + main nav */}
        <div className="flex items-center gap-6">
          <NavLink to="/" className="flex items-center gap-2 flex-shrink-0">
            <div
              style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
              className="w-7 h-7 rounded-lg flex items-center justify-center"
            >
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="text-sm font-bold text-theme-text">Neurobound</span>
          </NavLink>

          <div className="hidden sm:flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} className={navCls}>
                {link.label}
              </NavLink>
            ))}
          </div>
        </div>

        {/* Right side */}
        <div className="flex items-center gap-2">
          {hasRole(role, ROLES.ADMIN) && (
            <NavLink to="/admin" className={navCls}>Admin</NavLink>
          )}
          {hasRole(role, ROLES.SUPERADMIN) && (
            <NavLink to="/superadmin" className={superAdminCls}>Super Admin</NavLink>
          )}

          <div
            style={{ borderLeft: '1px solid rgba(77, 120, 255, 0.2)' }}
            className="hidden sm:flex items-center gap-2 pl-2"
          >
            <span className="text-xs text-theme-secondary max-w-[120px] truncate">
              {tenant?.name ?? user.email}
            </span>
            <NavLink to="/profile" className={profileCls}>Profile</NavLink>
            <ThemeToggle />
            <button
              onClick={handleSignOut}
              className="text-xs font-medium text-theme-secondary hover:text-theme-text px-2 py-1 rounded hover:bg-theme-alpha-10 transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>

      {/* Mobile nav */}
      <div className="sm:hidden flex gap-1 pb-2">
        {NAV_LINKS.map((link) => (
          <NavLink key={link.to} to={link.to} className={mobileNavCls}>
            {link.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

// --- App shell ---

function AppShell() {
  const { session } = useAuth();
  return (
    <div style={{ background: 'var(--bg-base)', minHeight: '100vh' }}>
      <DemoBanner />
      <NavBar />
      <main>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route path="/" element={session ? <Navigate to="/campaigns" replace /> : <LandingPage />} />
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
        <ThemeProvider>
          <TenantProvider>
          <AppShell />
        </TenantProvider>
          </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
