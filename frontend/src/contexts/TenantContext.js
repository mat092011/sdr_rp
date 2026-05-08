import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useEffect, useState } from 'react';
import { tenantApi, userApi } from '../api/gateway';
import { useAuth } from './AuthContext';
const TenantContext = createContext(null);
export function TenantProvider({ children }) {
    const { session } = useAuth();
    const [tenant, setTenant] = useState(null);
    const [role, setRole] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const loadTenant = async () => {
        if (!session) {
            setTenant(null);
            setRole(null);
            return;
        }
        setIsLoading(true);
        try {
            const [t, u] = await Promise.all([tenantApi.getMe(), userApi.getMe()]);
            setTenant(t);
            setRole(u.role);
        }
        catch {
            setTenant(null);
            setRole(null);
        }
        finally {
            setIsLoading(false);
        }
    };
    useEffect(() => {
        void loadTenant();
    }, [session?.user?.id]);
    const isDemo = tenant?.plan === 'demo';
    return (_jsx(TenantContext.Provider, { value: { tenant, role, isLoading, isDemo, refresh: loadTenant }, children: children }));
}
export function useTenant() {
    const ctx = useContext(TenantContext);
    if (!ctx)
        throw new Error('useTenant must be used within TenantProvider');
    return ctx;
}
