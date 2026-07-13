import type { UserRole } from '../types/index.js';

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

export function hasRole(userRole: UserRole, required: UserRole): boolean {
  return HIERARCHY[userRole] >= HIERARCHY[required];
}

export function assignableRoles(actorRole: UserRole): UserRole[] {
  switch (actorRole) {
    case ROLES.SUPERADMIN: return [ROLES.SUPERADMIN, ROLES.OWNER, ROLES.ADMIN, ROLES.USER];
    case ROLES.OWNER:      return [ROLES.OWNER, ROLES.ADMIN, ROLES.USER];
    case ROLES.ADMIN:      return [ROLES.ADMIN, ROLES.USER];
    default:               return [];
  }
}

// Strict hierarchy check: an actor can only act on users ranked strictly below
// them. Prevents an owner from removing another owner, or anyone from removing a
// super-admin, via the user-management routes.
export function canEditUser(actorRole: UserRole, targetRole: UserRole): boolean {
  return HIERARCHY[actorRole] > HIERARCHY[targetRole];
}
