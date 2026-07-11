import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { tenantApi, userApi } from '../api/gateway';
import { useAuth } from './AuthContext';
import { qk } from '../api/queryKeys';
import { STATIC_QUERY } from '../api/queryDefaults';
const TenantContext = createContext(null);
export function TenantProvider({ children }) {
    const { session } = useAuth();
    const queryClient = useQueryClient();
    const enabled = !!session;
    const tenantQuery = useQuery({
        queryKey: qk.tenantMe,
        queryFn: () => tenantApi.getMe(),
        enabled,
        ...STATIC_QUERY,
    });
    const meQuery = useQuery({
        queryKey: qk.me,
        queryFn: () => userApi.getMe(),
        enabled,
        ...STATIC_QUERY,
    });
    const refresh = useCallback(async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: qk.tenantMe }),
            queryClient.invalidateQueries({ queryKey: qk.me }),
        ]);
    }, [queryClient]);
    const tenant = (enabled && tenantQuery.data) ? tenantQuery.data : null;
    const role = (enabled && meQuery.data) ? meQuery.data.role : null;
    const isLoading = enabled && (tenantQuery.isLoading || meQuery.isLoading);
    const isDemo = tenant?.plan === 'demo';
    return (_jsx(TenantContext.Provider, { value: { tenant, role, isLoading, isDemo, refresh }, children: children }));
}
export function useTenant() {
    const ctx = useContext(TenantContext);
    if (!ctx)
        throw new Error('useTenant must be used within TenantProvider');
    return ctx;
}
