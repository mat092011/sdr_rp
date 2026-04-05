import type { ReactNode } from 'react';
import type { UserRole } from '../types';

interface Props {
  children: ReactNode;
  allowedRoles: UserRole[];
  userRole: UserRole | undefined;
  fallback?: ReactNode;
}

export function RoleGuard({ children, allowedRoles, userRole, fallback = null }: Props) {
  if (!userRole || !allowedRoles.includes(userRole)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}
