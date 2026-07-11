import { createContext, useContext } from 'react';
import type { Tenant, UserRole } from '../types';

export interface TenantContextValue {
  tenant: Tenant | null;
  role: UserRole | null;
  isLoading: boolean;
  isDemo: boolean;
  refresh: () => Promise<void>;
}

export const TenantContext = createContext<TenantContextValue | null>(null);

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used within TenantProvider');
  return ctx;
}
