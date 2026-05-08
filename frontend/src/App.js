import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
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
    defaultOptions: { queries: { staleTime: 30000, retry: 1 } },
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
const PROTECTED_ROUTES = [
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
// --- Helpers ---
const navCls = ({ isActive }) => `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${isActive
    ? 'bg-[rgba(0,51,230,0.25)] text-theme-text'
    : 'text-theme-secondary hover:text-theme-text hover:bg-theme-alpha-10'}`;
const superAdminCls = ({ isActive }) => `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${isActive
    ? 'bg-[rgba(77,0,200,0.3)] text-theme-text'
    : 'text-theme-secondary hover:text-theme-text hover:bg-theme-alpha-10'}`;
const mobileNavCls = ({ isActive }) => `flex-1 py-1.5 rounded-lg text-xs font-medium text-center transition-colors ${isActive ? 'bg-[rgba(0,51,230,0.25)] text-theme-text' : 'text-theme-secondary hover:text-theme-text'}`;
const profileCls = ({ isActive }) => `text-xs font-medium px-2 py-1 rounded transition-colors ${isActive
    ? 'text-theme-text bg-[rgba(0,51,230,0.25)]'
    : 'text-theme-secondary hover:text-theme-text hover:bg-theme-alpha-10'}`;
// --- NavBar ---
function NavBar() {
    const { user, signOut } = useAuth();
    const { tenant, role } = useTenant();
    const navigate = useNavigate();
    const location = useLocation();
    if (!user || PUBLIC_ROUTES.includes(location.pathname))
        return null;
    const handleSignOut = async () => {
        await signOut();
        navigate('/login');
    };
    return (_jsxs("nav", { style: {
            background: 'var(--bg-base-alpha)',
            borderBottom: '1px solid rgba(77, 120, 255, 0.15)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
        }, className: "px-4 sticky top-0 z-40", children: [_jsxs("div", { className: "max-w-7xl mx-auto flex items-center justify-between h-14", children: [_jsxs("div", { className: "flex items-center gap-6", children: [_jsxs(NavLink, { to: "/", className: "flex items-center gap-2 flex-shrink-0", children: [_jsx("div", { style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "w-7 h-7 rounded-lg flex items-center justify-center", children: _jsx("svg", { className: "w-4 h-4 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }) }), _jsx("span", { className: "text-sm font-bold text-theme-text", children: "Neurobound" })] }), _jsx("div", { className: "hidden sm:flex items-center gap-1", children: NAV_LINKS.map((link) => (_jsx(NavLink, { to: link.to, className: navCls, children: link.label }, link.to))) })] }), _jsxs("div", { className: "flex items-center gap-2", children: [hasRole(role, ROLES.ADMIN) && (_jsx(NavLink, { to: "/admin", className: navCls, children: "Admin" })), hasRole(role, ROLES.SUPERADMIN) && (_jsx(NavLink, { to: "/superadmin", className: superAdminCls, children: "Super Admin" })), _jsxs("div", { style: { borderLeft: '1px solid rgba(77, 120, 255, 0.2)' }, className: "hidden sm:flex items-center gap-2 pl-2", children: [_jsx("span", { className: "text-xs text-theme-secondary max-w-[120px] truncate", children: tenant?.name ?? user.email }), _jsx(NavLink, { to: "/profile", className: profileCls, children: "Profile" }), _jsx(ThemeToggle, {}), _jsx("button", { onClick: handleSignOut, className: "text-xs font-medium text-theme-secondary hover:text-theme-text px-2 py-1 rounded hover:bg-theme-alpha-10 transition-colors", children: "Sign out" })] })] })] }), _jsx("div", { className: "sm:hidden flex gap-1 pb-2", children: NAV_LINKS.map((link) => (_jsx(NavLink, { to: link.to, className: mobileNavCls, children: link.label }, link.to))) })] }));
}
// --- App shell ---
function AppShell() {
    const { session } = useAuth();
    return (_jsxs("div", { style: { background: 'var(--bg-base)', minHeight: '100vh' }, children: [_jsx(DemoBanner, {}), _jsx(NavBar, {}), _jsx("main", { children: _jsxs(Routes, { children: [_jsx(Route, { path: "/login", element: _jsx(LoginPage, {}) }), _jsx(Route, { path: "/reset-password", element: _jsx(ResetPasswordPage, {}) }), _jsx(Route, { path: "/accept-invite", element: _jsx(AcceptInvitePage, {}) }), _jsx(Route, { path: "/", element: session ? _jsx(Navigate, { to: "/campaigns", replace: true }) : _jsx(LandingPage, {}) }), _jsx(Route, { path: "/platform", element: _jsx(PlatformPage, {}) }), _jsx(Route, { path: "/pricing", element: _jsx(PricingPage, {}) }), PROTECTED_ROUTES.map(({ path, element, minRole }) => (_jsx(Route, { path: path, element: _jsx(ProtectedRoute, { children: minRole ? _jsx(RoleRoute, { minRole: minRole, children: element }) : element }) }, path))), _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "/", replace: true }) })] }) }), _jsx(UpgradeModal, {})] }));
}
export default function App() {
    return (_jsx(QueryClientProvider, { client: queryClient, children: _jsx(AuthProvider, { children: _jsx(ThemeProvider, { children: _jsx(TenantProvider, { children: _jsx(AppShell, {}) }) }) }) }));
}
