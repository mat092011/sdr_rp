import { Fragment, lazy, Suspense } from 'react';
import type { ComponentType } from 'react';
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
import i18n, { loadAppNamespaces, type SupportedLanguage } from './i18n';
import { NON_DEFAULT_LOCALES, isMarketingPath } from './i18n/routing';
import type { UserRole } from './types';
import { MarketingHeader } from './components/layout/MarketingHeader';
import {
  APP_HEADER_HEIGHT,
  HIDE_HEADER_PATHS,
  SIDEBAR_RAIL_WIDTH,
  SIDEBAR_WIDTH,
  hidesChrome,
  hidesMarketingHeader,
} from './components/layout/chrome';
import { ModeProvider } from './contexts/ModeProvider';
import { AnalyticsIdentity } from './components/AnalyticsIdentity';
import { ConsentBanner } from './components/ConsentBanner';
import { useSidebar } from './contexts/SidebarContext';
import { SidebarProvider } from './contexts/SidebarProvider';

// Signed-in-only chrome. Both already render conditionally, so splitting them keeps
// their code off the critical path of the prerendered marketing pages, which are the
// only routes a first-time visitor (or a crawler) ever downloads.
/**
 * A route that only exists behind sign-in.
 *
 * Its chunk and the signed-in half of the dictionaries are awaited together, so
 * the Suspense fallback that already covers the chunk covers the words too — and
 * the marketing pages, which can never reach one of these routes, never download
 * the `train`, `report` or `admin` vocabulary.
 */
// The `any` mirrors React.lazy's own constraint. Narrowing it makes inference
// resolve `never` for the propless pages and every call site fails to typecheck.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function appPage<T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>,
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    const [mod] = await Promise.all([
      load(),
      loadAppNamespaces(i18n.language as SupportedLanguage),
    ]);
    return mod;
  });
}

const AssistantOverlay = appPage(() =>
  import('./features/assistant/AssistantOverlay').then(m => ({ default: m.AssistantOverlay })),
);
const ProblemReportButton = appPage(() =>
  import('./components/ProblemReportButton').then(m => ({ default: m.ProblemReportButton })),
);

const LoginPage = lazy(() => import('./features/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const ResetPasswordPage = lazy(() => import('./features/auth/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })));
const AcceptInvitePage = lazy(() => import('./features/auth/AcceptInvitePage').then(m => ({ default: m.AcceptInvitePage })));
const GeneratePage = appPage(() => import('./features/generate/GeneratePage').then(m => ({ default: m.GeneratePage })));
const GenerateHistoryPage = appPage(() => import('./features/generate/HistoryPage').then(m => ({ default: m.HistoryPage })));
const ResearchPage = appPage(() => import('./features/research/ResearchPage').then(m => ({ default: m.ResearchPage })));
const TrainPage = appPage(() => import('./features/train/TrainPage').then(m => ({ default: m.TrainPage })));
const ReportPage = appPage(() => import('./features/report/ReportPage').then(m => ({ default: m.ReportPage })));
const CallHistoryPage = appPage(() => import('./features/report/CallHistoryPage').then(m => ({ default: m.CallHistoryPage })));
const TenantAdminPage = appPage(() => import('./features/admin/TenantAdminPage').then(m => ({ default: m.TenantAdminPage })));
const SuperAdminPage = appPage(() => import('./features/admin/SuperAdminPage').then(m => ({ default: m.SuperAdminPage })));
const LandingPage = lazy(() => import('./features/landing/LandingPage').then(m => ({ default: m.LandingPage })));
const PricingPage = lazy(() => import('./features/landing/PricingPage').then(m => ({ default: m.PricingPage })));
const PlatformPage = lazy(() => import('./features/landing/PlatformPage').then(m => ({ default: m.PlatformPage })));
const ContactPage = lazy(() => import('./features/landing/ContactPage').then(m => ({ default: m.ContactPage })));
const PrivacyPage = lazy(() => import('./features/landing/PrivacyPage').then(m => ({ default: m.PrivacyPage })));
const CookiesPage = lazy(() => import('./features/landing/CookiesPage').then(m => ({ default: m.CookiesPage })));
const DemoPage = lazy(() => import('./features/demo/DemoPage').then(m => ({ default: m.DemoPage })));
const ProfilePage = appPage(() => import('./features/profile/ProfilePage').then(m => ({ default: m.ProfilePage })));
const CampaignsPage = appPage(() => import('./features/campaigns/CampaignsPage').then(m => ({ default: m.CampaignsPage })));
const CampaignChatPage = appPage(() => import('./features/campaigns/CampaignChatPage').then(m => ({ default: m.CampaignChatPage })));
const CampaignDetailPage = appPage(() => import('./features/campaigns/CampaignDetailPage').then(m => ({ default: m.CampaignDetailPage })));
const DashboardPage = appPage(() => import('./features/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
// Design-system workbench, dev only. The `import.meta.env.DEV` test has to wrap
// the `lazy()` itself, not just the <Route> below: a top-level `import()` is
// enough for Rollup to emit the chunk even when nothing renders it, which put
// the page and all of Base UI into the production bundle. Guarded here, the
// dynamic import sits in a branch that constant-folds away and no chunk is built.
const PrimitivesPage = import.meta.env.DEV
  ? appPage(() => import('./features/dev/PrimitivesPage').then(m => ({ default: m.PrimitivesPage })))
  : null;

// The signed-in chrome, loaded only once a route needs it.
//
// The routes were already lazy, but this chrome was not, so a visitor reading the
// landing page downloaded the header, the sidebar and three dialogs — and through
// them Base UI's Menu, Drawer, ScrollArea and floating-ui — before seeing a word.
// None of it can render on a marketing page: the header is the `isMarketing`
// branch below, the sidebar needs a user, and the three dialogs are driven by
// tenant state that only exists after sign-in.
//
// The layout does not wait for any of it. `<main>`'s padding and the sidebar
// width come from the constants in `chrome.ts`, which is why they moved there —
// so the chunk arriving late changes what is painted, never where it sits.
const AppHeader = lazy(() =>
  import('./components/layout/AppHeader').then(m => ({ default: m.AppHeader })),
);
const AppSidebar = lazy(() =>
  import('./components/layout/AppSidebar').then(m => ({ default: m.AppSidebar })),
);
const UpgradeModal = lazy(() =>
  import('./components/UpgradeModal').then(m => ({ default: m.UpgradeModal })),
);
const DemoQuotaModal = lazy(() =>
  import('./components/DemoQuotaModal').then(m => ({ default: m.DemoQuotaModal })),
);
const TenantInactiveScreen = lazy(() =>
  import('./components/TenantInactiveScreen').then(m => ({ default: m.TenantInactiveScreen })),
);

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
  // Two entries, not one with an optional param. `/report` builds a report from
  // a whole call session handed over in `location.state`, which cannot live in a
  // URL; `/report/:id` loads one that was already persisted, which is what the
  // sidebar and call history link to (§5.2).
  { path: '/report', element: <ReportPage /> },
  { path: '/report/:id', element: <ReportPage /> },
  { path: '/reports', element: <CallHistoryPage /> },
  { path: '/profile', element: <ProfilePage /> },
  { path: '/admin', element: <TenantAdminPage />, minRole: ROLES.ADMIN },
  { path: '/superadmin', element: <SuperAdminPage />, minRole: ROLES.SUPERADMIN },
];

function AppShellInner() {
  const { session } = useAuth();
  const { user } = useAuth();
  const { isDemo } = useTenant();
  const location = useLocation();
  const { collapsed } = useSidebar();
  const hasSidebar = !!user && !hidesChrome(location.pathname);
  const sidebarWidth = hasSidebar ? (collapsed ? SIDEBAR_RAIL_WIDTH : SIDEBAR_WIDTH) : '0px';
  const hideHeader = HIDE_HEADER_PATHS.includes(location.pathname);
  const hideMarketingHeader = hidesMarketingHeader(location.pathname);
  // The marketing pages keep the header they had; the app gets the new shell.
  // One component serving both is the shape that let the marketing nav leak onto
  // `/primitives`, so the choice is made here, once, and nowhere else.
  const isMarketing = isMarketingPath(location.pathname);
  const topChrome = isDemo ? APP_HEADER_HEIGHT + DEMO_BANNER_HEIGHT : APP_HEADER_HEIGHT;

  const mainStyle = {
    '--sidebar-w': sidebarWidth,
    // /demo owns a compact header inside its page. Reserving the shared fixed
    // marketing header here leaves an empty 64px strip above that header.
    paddingTop: hideHeader || hideMarketingHeader ? undefined : topChrome,
    // Only while there is a sidebar to collapse. Animating padding costs a layout
    // pass per frame, and it was being paid on every chromeless page — where the
    // padding is a constant 0 and nothing can ever transition.
    transition: hasSidebar ? 'padding-left var(--dur-base)' : undefined,
  } as React.CSSProperties;

  return (
    // `data-surface` is how marketing goes light-only (roadmap §8 decision 14).
    // The attribute re-declares the light token values for this subtree in
    // index.css, so nothing is written to localStorage and the marketing path
    // list is not copied into a place that cannot import `isMarketingPath`.
    // It rides on `isMarketing`, which this component already computes for the
    // header split — the same seam decision 14 names.
    <div
      data-surface={isMarketing ? 'marketing' : undefined}
      style={{ background: 'rgb(var(--surface-page))', minHeight: '100vh' }}
    >
      <DemoBanner />
      {/* /demo renders its own minimal head: the shared marketing header carries three
          nav links and a CTA of its own, and the brief allows the page exactly one. */}
      {!hideHeader && !hideMarketingHeader &&
        (isMarketing ? (
          <MarketingHeader />
        ) : (
          // No fallback: the height is reserved by `mainStyle` either way, so an
          // empty strip for one frame beats a placeholder that has to be replaced.
          <Suspense fallback={null}>
            <AppHeader />
          </Suspense>
        ))}
      {!isMarketing && (
        <Suspense fallback={null}>
          <AppSidebar />
        </Suspense>
      )}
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
            <Route path="/cookies" element={<CookiesPage />} />
            <Route path="/demo" element={<DemoPage />} />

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
                <Route path={`/${locale}/cookies`} element={<CookiesPage />} />
                <Route path={`/${locale}/demo`} element={<DemoPage />} />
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
      {!isMarketing && (
        <Suspense fallback={null}>
          <UpgradeModal />
          <DemoQuotaModal />
          <TenantInactiveScreen />
        </Suspense>
      )}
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
    // ModeProvider reads the URL and navigates, so it has to sit inside the
    // router — which is why it lives here rather than beside the other providers
    // in `App` below.
    <ModeProvider>
      <SidebarProvider>
        <AppShellInner />
      </SidebarProvider>
    </ModeProvider>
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
