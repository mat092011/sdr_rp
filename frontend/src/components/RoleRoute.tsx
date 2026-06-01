import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useTenant } from '../contexts/TenantContext';
import type { UserRole } from '../types';
import { hasRole } from '../lib/roles';

interface Props {
  children: ReactNode;
  minRole: UserRole;
  redirectTo?: string;
}

export function RoleRoute({ children, minRole, redirectTo = '/dashboard' }: Props) {
  const { role, isLoading } = useTenant();

  if (isLoading) return null;
  if (!hasRole(role, minRole)) return <Navigate to={redirectTo} replace />;

  return <>{children}</>;
}
