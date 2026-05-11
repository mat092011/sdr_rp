import { createContext, useContext, useCallback } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Tenant, UserRole } from '../types';
import { tenantApi, userApi } from '../api/gateway';
import { useAuth } from './AuthContext';
import { qk } from '../api/queryKeys';
import { STATIC_QUERY } from '../api/queryDefaults';

interface TenantContextValue {
  tenant: Tenant | null;
  role: UserRole | null;
  isLoading: boolean;
  isDemo: boolean;
  refresh: () => Promise<void>;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export function TenantProvider({ children }: { children: ReactNode }) {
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
  const role = (enabled && meQuery.data) ? (meQuery.data.role as UserRole) : null;
  const isLoading = enabled && (tenantQuery.isLoading || meQuery.isLoading);
  const isDemo = tenant?.plan === 'demo';

  return (
    <TenantContext.Provider value={{ tenant, role, isLoading, isDemo, refresh }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used within TenantProvider');
  return ctx;
}
