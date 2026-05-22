import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TenantProvider } from './contexts/TenantContext';
import { LocaleProvider } from './contexts/LocaleContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RoleRoute } from './components/RoleRoute';
import { DemoBanner } from './components/DemoBanner';
import { ROLES } from './lib/roles';
import type { UserRole } from './types';
import { UpgradeModal } from './components/UpgradeModal';
import { AppHeader } from './components/layout/AppHeader';
import { AppSidebar } from './components/layout/AppSidebar';
import { SidebarProvider, useSidebar } from './contexts/SidebarContext';
import { LoginPage } from './features/auth/LoginPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { AcceptInvitePage } from './features/auth/AcceptInvitePage';
import { GeneratePage } from './features/generate/GeneratePage';
import { SequencesPage } from './features/sequences/SequencesPage';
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
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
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
  { path: '/sequences', element: <SequencesPage /> },
  { path: '/research', element: <ResearchPage /> },
  { path: '/train', element: <TrainPage /> },
  { path: '/report', element: <ReportPage /> },
  { path: '/reports', element: <CallHistoryPage /> },
  { path: '/profile', element: <ProfilePage /> },
  { path: '/admin', element: <TenantAdminPage />, minRole: ROLES.ADMIN },
  { path: '/superadmin', element: <SuperAdminPage />, minRole: ROLES.SUPERADMIN },
];

const HIDE_CHROME_PATHS = ['/', '/landing', '/platform', '/pricing', '/login', '/reset-password', '/accept-invite'];

function AppShellInner() {
  const { session } = useAuth();
  const { user } = useAuth();
  const location = useLocation();
  const { collapsed } = useSidebar();
  const hasSidebar = !!user && !HIDE_CHROME_PATHS.includes(location.pathname);
  const sidebarWidth = hasSidebar ? (collapsed ? '3.5rem' : '13rem') : undefined;
  const hideHeader = ['/login', '/reset-password', '/accept-invite'].includes(location.pathname);

  return (
    <div style={{ background: '#030b1a', minHeight: '100vh' }}>
      <DemoBanner />
      <AppHeader />
      <AppSidebar />
      <main style={{ paddingLeft: sidebarWidth, paddingTop: hideHeader ? undefined : 64, transition: 'padding-left 0.2s' }}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route path="/" element={session ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
          <Route path="/landing" element={<LandingPage />} />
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

function AppShell() {
  return (
    <SidebarProvider>
      <AppShellInner />
    </SidebarProvider>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LocaleProvider>
          <TenantProvider>
            <AppShell />
          </TenantProvider>
        </LocaleProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
