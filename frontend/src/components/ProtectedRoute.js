import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTenant } from '../contexts/TenantContext';
export function ProtectedRoute({ children }) {
    const { session, isLoading: authLoading } = useAuth();
    const { isLoading: tenantLoading } = useTenant();
    if (authLoading || tenantLoading) {
        return (_jsx("div", { className: "flex items-center justify-center min-h-screen bg-gray-50", children: _jsxs("div", { className: "flex flex-col items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" }), _jsx("p", { className: "text-sm text-gray-500", children: "Loading..." })] }) }));
    }
    if (!session) {
        return _jsx(Navigate, { to: "/login", replace: true });
    }
    return _jsx(_Fragment, { children: children });
}
