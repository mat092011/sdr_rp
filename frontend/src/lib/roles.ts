import type { UserRole } from '../types';

export const ROLES = {
  SUPERADMIN: 'superadmin' as const,
  OWNER: 'owner' as const,
  ADMIN: 'admin' as const,
  USER: 'user' as const,
} satisfies Record<string, UserRole>;

const HIERARCHY: Record<UserRole, number> = {
  superadmin: 4,
  owner: 3,
  admin: 2,
  user: 1,
};

export function hasRole(userRole: UserRole | null, min: UserRole): boolean {
  return !!userRole && HIERARCHY[userRole] >= HIERARCHY[min];
}

export function assignableRoles(actorRole: UserRole | null): UserRole[] {
  switch (actorRole) {
    case ROLES.SUPERADMIN: return ['superadmin', 'owner', 'admin', 'user'];
    case ROLES.OWNER:      return ['owner', 'admin', 'user'];
    case ROLES.ADMIN:      return ['admin', 'user'];
    default:               return [];
  }
}

export function canEditUser(actorRole: UserRole | null, targetRole: UserRole): boolean {
  return !!actorRole && HIERARCHY[actorRole] > HIERARCHY[targetRole];
}
