import { Routes, Route, Navigate, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TenantProvider, useTenant } from './contexts/TenantContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RoleRoute } from './components/RoleRoute';
import { DemoBanner } from './components/DemoBanner';
import { ROLES, hasRole } from './lib/roles';
import { UpgradeModal } from './components/UpgradeModal';
import { LoginPage } from './features/auth/LoginPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { AcceptInvitePage } from './features/auth/AcceptInvitePage';
import { GeneratePage } from './features/generate/GeneratePage';
import { ResearchPage } from './features/research/ResearchPage';
import { TrainPage } from './features/train/TrainPage';
import { ReportPage } from './features/report/ReportPage';
import { TenantAdminPage } from './features/admin/TenantAdminPage';
import { SuperAdminPage } from './features/admin/SuperAdminPage';
import { LandingPage } from './features/landing/LandingPage';
import { PricingPage } from './features/landing/PricingPage';
import { PlatformPage } from './features/landing/PlatformPage';
import { ProfilePage } from './features/profile/ProfilePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

// --- Navigation ---
const NAV_LINKS = [
  { to: '/generate', label: 'Generate' },
  { to: '/research', label: 'Research' },
  { to: '/train', label: 'Train' },
];

const PUBLIC_ROUTES = ['/', '/platform', '/pricing'];

function NavBar() {
  const { user, signOut } = useAuth();
  const { tenant, role } = useTenant();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  if (!user || PUBLIC_ROUTES.includes(location.pathname)) return null;

  return (
    <nav
      style={{
        background: 'rgba(3, 11, 26, 0.85)',
        borderBottom: '1px solid rgba(77, 120, 255, 0.15)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
      className="px-4 sticky top-0 z-40"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between h-14">
        {/* Logo */}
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
            <span className="text-sm font-bold text-[#f0f4ff]">Neurobound</span>
          </NavLink>

          {/* Main nav */}
          <div className="hidden sm:flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[rgba(0,51,230,0.25)] text-[#f0f4ff]'
                      : 'text-[#85a8ff] hover:text-[#f0f4ff] hover:bg-[rgba(77,120,255,0.1)]'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>
        </div>

        {/* Right side */}
        <div className="flex items-center gap-2">
          {/* Admin links */}
          {hasRole(role, ROLES.ADMIN) && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[rgba(0,51,230,0.25)] text-[#f0f4ff]'
                    : 'text-[#85a8ff] hover:text-[#f0f4ff] hover:bg-[rgba(77,120,255,0.1)]'
                }`
              }
            >
              Admin
            </NavLink>
          )}
          {hasRole(role, ROLES.SUPERADMIN) && (
            <NavLink
              to="/superadmin"
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[rgba(77,0,200,0.3)] text-[#f0f4ff]'
                    : 'text-[#85a8ff] hover:text-[#f0f4ff] hover:bg-[rgba(77,120,255,0.1)]'
                }`
              }
            >
              Super Admin
            </NavLink>
          )}

          {/* User info */}
          <div
            style={{ borderLeft: '1px solid rgba(77, 120, 255, 0.2)' }}
            className="hidden sm:flex items-center gap-2 pl-2"
          >
            <span className="text-xs text-[#85a8ff] max-w-[120px] truncate">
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
      </div>

      {/* Mobile nav */}
      <div className="sm:hidden flex gap-1 pb-2">
        {NAV_LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              `flex-1 py-1.5 rounded-lg text-xs font-medium text-center transition-colors ${
                isActive
                  ? 'bg-[rgba(0,51,230,0.25)] text-[#f0f4ff]'
                  : 'text-[#85a8ff] hover:text-[#f0f4ff]'
              }`
            }
          >
            {link.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

// --- App shell (needs auth context) ---
function AppShell() {
  return (
    <div style={{ background: '#030b1a', minHeight: '100vh' }}>
      <DemoBanner />
      <NavBar />
      <main>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route path="/" element={<LandingPage />} />
          <Route path="/platform" element={<PlatformPage />} />
          <Route path="/pricing" element={<PricingPage />} />

          <Route
            path="/generate"
            element={
              <ProtectedRoute>
                <GeneratePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/research"
            element={
              <ProtectedRoute>
                <ResearchPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/train"
            element={
              <ProtectedRoute>
                <TrainPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/report"
            element={
              <ProtectedRoute>
                <ReportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <RoleRoute minRole={ROLES.ADMIN}>
                  <TenantAdminPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/superadmin"
            element={
              <ProtectedRoute>
                <RoleRoute minRole={ROLES.SUPERADMIN}>
                  <SuperAdminPage />
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Catch-all */}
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
