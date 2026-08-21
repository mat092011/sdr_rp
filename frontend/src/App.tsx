import { Fragment, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from './contexts/AuthContext';
import { AuthProvider } from './contexts/AuthProvider';
import { TenantProvider } from './contexts/TenantProvider';
import { Spinner } from './components/ui';
import { LocaleProvider } from './contexts/LocaleProvider';
import { ThemeProvider } from './contexts/ThemeProvider';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RoleRoute } from './components/RoleRoute';
import { DemoBanner, DEMO_BANNER_HEIGHT } from './components/DemoBanner';
import { useTenant } from './contexts/TenantContext';
import { ROLES } from './lib/roles';
import { NON_DEFAULT_LOCALES, isMarketingPath } from './i18n/routing';
import type { UserRole } from './types';
import { UpgradeModal } from './components/UpgradeModal';
import { TenantInactiveScreen } from './components/TenantInactiveScreen';
import { AppHeader } from './components/layout/AppHeader';
import { HIDE_HEADER_PATHS } from './components/layout/chrome';
import { AppSidebar } from './components/layout/AppSidebar';
import { AnalyticsIdentity } from './components/AnalyticsIdentity';
import { ConsentBanner } from './components/ConsentBanner';
import { useSidebar } from './contexts/SidebarContext';
import { SidebarProvider } from './contexts/SidebarProvider';

// Signed-in-only chrome. Both already render conditionally, so splitting them keeps
// their code off the critical path of the prerendered marketing pages, which are the
// only routes a first-time visitor (or a crawler) ever downloads.
const AssistantOverlay = lazy(() =>
  import('./features/assistant/AssistantOverlay').then(m => ({ default: m.AssistantOverlay })),
);
const ProblemReportButton = lazy(() =>
  import('./components/ProblemReportButton').then(m => ({ default: m.ProblemReportButton })),
);

const LoginPage = lazy(() => import('./features/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const ResetPasswordPage = lazy(() => import('./features/auth/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })));
const AcceptInvitePage = lazy(() => import('./features/auth/AcceptInvitePage').then(m => ({ default: m.AcceptInvitePage })));
const GeneratePage = lazy(() => import('./features/generate/GeneratePage').then(m => ({ default: m.GeneratePage })));
const GenerateHistoryPage = lazy(() => import('./features/generate/HistoryPage').then(m => ({ default: m.HistoryPage })));
const ResearchPage = lazy(() => import('./features/research/ResearchPage').then(m => ({ default: m.ResearchPage })));
const TrainPage = lazy(() => import('./features/train/TrainPage').then(m => ({ default: m.TrainPage })));
const ReportPage = lazy(() => import('./features/report/ReportPage').then(m => ({ default: m.ReportPage })));
const CallHistoryPage = lazy(() => import('./features/report/CallHistoryPage').then(m => ({ default: m.CallHistoryPage })));
const TenantAdminPage = lazy(() => import('./features/admin/TenantAdminPage').then(m => ({ default: m.TenantAdminPage })));
const SuperAdminPage = lazy(() => import('./features/admin/SuperAdminPage').then(m => ({ default: m.SuperAdminPage })));
const LandingPage = lazy(() => import('./features/landing/LandingPage').then(m => ({ default: m.LandingPage })));
const PricingPage = lazy(() => import('./features/landing/PricingPage').then(m => ({ default: m.PricingPage })));
const PlatformPage = lazy(() => import('./features/landing/PlatformPage').then(m => ({ default: m.PlatformPage })));
const ContactPage = lazy(() => import('./features/landing/ContactPage').then(m => ({ default: m.ContactPage })));
const PrivacyPage = lazy(() => import('./features/landing/PrivacyPage').then(m => ({ default: m.PrivacyPage })));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage').then(m => ({ default: m.ProfilePage })));
const CampaignsPage = lazy(() => import('./features/campaigns/CampaignsPage').then(m => ({ default: m.CampaignsPage })));
const CampaignChatPage = lazy(() => import('./features/campaigns/CampaignChatPage').then(m => ({ default: m.CampaignChatPage })));
const CampaignDetailPage = lazy(() => import('./features/campaigns/CampaignDetailPage').then(m => ({ default: m.CampaignDetailPage })));
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
// Design-system workbench, dev only. The `import.meta.env.DEV` test has to wrap
// the `lazy()` itself, not just the <Route> below: a top-level `import()` is
// enough for Rollup to emit the chunk even when nothing renders it, which put
// the page and all of Base UI into the production bundle. Guarded here, the
// dynamic import sits in a branch that constant-folds away and no chunk is built.
const PrimitivesPage = import.meta.env.DEV
  ? lazy(() => import('./features/dev/PrimitivesPage').then(m => ({ default: m.PrimitivesPage })))
  : null;

const RouteFallback = () => (
  <div className="flex items-center justify-center min-h-screen">
    <Spinner size="lg" />
  </div>
);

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
  { path: '/generate/history', element: <GenerateHistoryPage /> },
  { path: '/sequences', element: <Navigate to="/generate" replace /> },
  { path: '/research', element: <ResearchPage /> },
  { path: '/train', element: <TrainPage /> },
  { path: '/report', element: <ReportPage /> },
  { path: '/reports', element: <CallHistoryPage /> },
  { path: '/profile', element: <ProfilePage /> },
  { path: '/admin', element: <TenantAdminPage />, minRole: ROLES.ADMIN },
  { path: '/superadmin', element: <SuperAdminPage />, minRole: ROLES.SUPERADMIN },
];

/** Marketing pages exist under a locale prefix too (/de/pricing), so this is a test, not a list. */
const hidesChrome = (pathname: string) =>
  isMarketingPath(pathname) || HIDE_HEADER_PATHS.includes(pathname);

function AppShellInner() {
  const { session } = useAuth();
  const { user } = useAuth();
  const { isDemo } = useTenant();
  const location = useLocation();
  const { collapsed } = useSidebar();
  const hasSidebar = !!user && !hidesChrome(location.pathname);
  const sidebarWidth = hasSidebar ? (collapsed ? '3.5rem' : '13rem') : '0px';
  const hideHeader = HIDE_HEADER_PATHS.includes(location.pathname);
  const topChrome = isDemo ? 64 + DEMO_BANNER_HEIGHT : 64;

  const mainStyle = {
    '--sidebar-w': sidebarWidth,
    paddingTop: hideHeader ? undefined : topChrome,
    // Only while there is a sidebar to collapse. Animating padding costs a layout
    // pass per frame, and it was being paid on every chromeless page — where the
    // padding is a constant 0 and nothing can ever transition.
    transition: hasSidebar ? 'padding-left 0.2s' : undefined,
  } as React.CSSProperties;

  return (
    <div style={{ background: 'rgb(var(--surface-page))', minHeight: '100vh' }}>
      <DemoBanner />
      <AppHeader />
      <AppSidebar />
      <main className="md:pl-(--sidebar-w)" style={mainStyle}>
        {/* key resets the boundary on navigation so one crashed page doesn't brick the rest */}
        <ErrorBoundary key={location.pathname}>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/accept-invite" element={<AcceptInvitePage />} />
            <Route path="/" element={session ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
            <Route path="/landing" element={<LandingPage />} />
            <Route path="/platform" element={<PlatformPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />

            {/* Design-system workbench — see the guarded lazy() above. Deliberately not
                in seo/config.ts's ROUTE_SLUGS, so the prerender and sitemap never see it. */}
            {PrimitivesPage && <Route path="/primitives" element={<PrimitivesPage />} />}

            {/* Non-English marketing pages live under a path prefix so each translation
                has its own indexable URL. Segments are explicit rather than `/:locale`
                so an unknown path still falls through to the catch-all below. */}
            {NON_DEFAULT_LOCALES.map((locale) => (
              <Fragment key={locale}>
                <Route path={`/${locale}`} element={<LandingPage />} />
                <Route path={`/${locale}/platform`} element={<PlatformPage />} />
                <Route path={`/${locale}/pricing`} element={<PricingPage />} />
                <Route path={`/${locale}/contact`} element={<ContactPage />} />
                <Route path={`/${locale}/privacy`} element={<PrivacyPage />} />
              </Fragment>
            ))}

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
        </Suspense>
        </ErrorBoundary>
      </main>
      <UpgradeModal />
      <TenantInactiveScreen />
      {/* No fallback: both are floating affordances, so an empty frame while the
          chunk arrives is better than a placeholder shifting the layout. */}
      <Suspense fallback={null}>
        {session && <AssistantOverlay />}
        {user && !hidesChrome(location.pathname) && <ProblemReportButton />}
      </Suspense>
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
        <ThemeProvider>
          <LocaleProvider>
            <TenantProvider>
              <AnalyticsIdentity />
              <ConsentBanner />
              <AppShell />
            </TenantProvider>
          </LocaleProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
