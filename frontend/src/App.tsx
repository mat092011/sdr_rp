import { Routes, Route, Navigate, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TenantProvider, useTenant } from './contexts/TenantContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RoleRoute } from './components/RoleRoute';
import { DemoBanner } from './components/DemoBanner';
import { ROLES } from './lib/roles';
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

const HIDE_HEADER_PATHS = ['/', '/platform', '/pricing', '/login', '/reset-password', '/accept-invite'];

function AppHeader() {
  const { user, signOut } = useAuth();
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user || HIDE_HEADER_PATHS.includes(location.pathname)) return null;

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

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
        {/* Logo → dashboard */}
        <NavLink to="/dashboard" className="flex items-center gap-2 flex-shrink-0">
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

        {/* Right side */}
        <div
          className="flex items-center gap-2"
          style={{ borderLeft: '1px solid rgba(77,120,255,0.2)', paddingLeft: '12px' }}
        >
          <span className="text-xs max-w-[120px] truncate hidden sm:block" style={{ color: '#85a8ff' }}>
            {tenant?.name ?? user.email}
          </span>
          <NavLink
            to="/profile"
            className={({ isActive }) =>
              `text-xs font-medium px-2 py-1 rounded transition-colors ${
                isActive
                  ? 'text-[#f0f4ff] bg-[rgba(0,51,230,0.25)]'
                  : 'text-[#85a8ff] hover:text-[#f0f4ff] hover:bg-[rgba(77,120,255,0.1)]'
              }`
            }
          >
            Profile
          </NavLink>
          <button
            onClick={handleSignOut}
            className="text-xs font-medium text-[#85a8ff] hover:text-[#f0f4ff] px-2 py-1 rounded hover:bg-[rgba(77,120,255,0.1)] transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>
    </nav>
  );
}

function AppShell() {
  const { session } = useAuth();
  return (
    <div style={{ background: '#030b1a', minHeight: '100vh' }}>
      <DemoBanner />
      <AppHeader />
      <main>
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
