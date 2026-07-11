import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TenantProvider } from './contexts/TenantContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RoleRoute } from './components/RoleRoute';
import { DemoBanner } from './components/DemoBanner';
import { ROLES } from './lib/roles';
import { UpgradeModal } from './components/UpgradeModal';
import { AppHeader } from './components/layout/AppHeader';
import { AppSidebar } from './components/layout/AppSidebar';
import { SidebarProvider, useSidebar } from './contexts/SidebarContext';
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
    defaultOptions: {
        queries: {
            staleTime: 60000,
            gcTime: 5 * 60000,
            refetchOnWindowFocus: false,
            retry: 1,
        },
    },
});
const PROTECTED_ROUTES = [
    { path: '/dashboard', element: _jsx(DashboardPage, {}) },
    { path: '/campaigns', element: _jsx(CampaignsPage, {}) },
    { path: '/campaigns/:id/chat', element: _jsx(CampaignChatPage, {}) },
    { path: '/campaigns/:id', element: _jsx(CampaignDetailPage, {}) },
    { path: '/generate', element: _jsx(GeneratePage, {}) },
    { path: '/research', element: _jsx(ResearchPage, {}) },
    { path: '/train', element: _jsx(TrainPage, {}) },
    { path: '/report', element: _jsx(ReportPage, {}) },
    { path: '/reports', element: _jsx(CallHistoryPage, {}) },
    { path: '/profile', element: _jsx(ProfilePage, {}) },
    { path: '/admin', element: _jsx(TenantAdminPage, {}), minRole: ROLES.ADMIN },
    { path: '/superadmin', element: _jsx(SuperAdminPage, {}), minRole: ROLES.SUPERADMIN },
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
    return (_jsxs("div", { style: { background: '#030b1a', minHeight: '100vh' }, children: [_jsx(DemoBanner, {}), _jsx(AppHeader, {}), _jsx(AppSidebar, {}), _jsx("main", { style: { paddingLeft: sidebarWidth, paddingTop: hideHeader ? undefined : 64, transition: 'padding-left 0.2s' }, children: _jsxs(Routes, { children: [_jsx(Route, { path: "/login", element: _jsx(LoginPage, {}) }), _jsx(Route, { path: "/reset-password", element: _jsx(ResetPasswordPage, {}) }), _jsx(Route, { path: "/accept-invite", element: _jsx(AcceptInvitePage, {}) }), _jsx(Route, { path: "/", element: session ? _jsx(Navigate, { to: "/dashboard", replace: true }) : _jsx(LandingPage, {}) }), _jsx(Route, { path: "/landing", element: _jsx(LandingPage, {}) }), _jsx(Route, { path: "/platform", element: _jsx(PlatformPage, {}) }), _jsx(Route, { path: "/pricing", element: _jsx(PricingPage, {}) }), PROTECTED_ROUTES.map(({ path, element, minRole }) => (_jsx(Route, { path: path, element: _jsx(ProtectedRoute, { children: minRole ? _jsx(RoleRoute, { minRole: minRole, children: element }) : element }) }, path))), _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "/", replace: true }) })] }) }), _jsx(UpgradeModal, {})] }));
}
function AppShell() {
    return (_jsx(SidebarProvider, { children: _jsx(AppShellInner, {}) }));
}
export default function App() {
    return (_jsx(QueryClientProvider, { client: queryClient, children: _jsx(AuthProvider, { children: _jsx(TenantProvider, { children: _jsx(AppShell, {}) }) }) }));
}
