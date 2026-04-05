import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Tenant } from '../types';
import { tenantApi } from '../api/gateway';
import { useAuth } from './AuthContext';

interface TenantContextValue {
  tenant: Tenant | null;
  isLoading: boolean;
  isDemo: boolean;
  refresh: () => Promise<void>;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export function TenantProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const loadTenant = async () => {
    if (!session) {
      setTenant(null);
      return;
    }
    setIsLoading(true);
    try {
      const t = await tenantApi.getMe();
      setTenant(t);
    } catch {
      setTenant(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadTenant();
  }, [session?.user?.id]);

  const isDemo = tenant?.plan === 'demo';

  return (
    <TenantContext.Provider value={{ tenant, isLoading, isDemo, refresh: loadTenant }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used within TenantProvider');
  return ctx;
}
