import { jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import { Navigate } from 'react-router-dom';
import { useTenant } from '../contexts/TenantContext';
import { hasRole } from '../lib/roles';
export function RoleRoute({ children, minRole, redirectTo = '/generate' }) {
    const { role, isLoading } = useTenant();
    if (isLoading)
        return null;
    if (!hasRole(role, minRole))
        return _jsx(Navigate, { to: redirectTo, replace: true });
    return _jsx(_Fragment, { children: children });
}
