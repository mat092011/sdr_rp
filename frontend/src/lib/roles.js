export const ROLES = {
    SUPERADMIN: 'superadmin',
    OWNER: 'owner',
    ADMIN: 'admin',
    USER: 'user',
};
const HIERARCHY = {
    superadmin: 4,
    owner: 3,
    admin: 2,
    user: 1,
};
export function hasRole(userRole, min) {
    return !!userRole && HIERARCHY[userRole] >= HIERARCHY[min];
}
export function assignableRoles(actorRole) {
    switch (actorRole) {
        case ROLES.SUPERADMIN: return ['superadmin', 'owner', 'admin', 'user'];
        case ROLES.OWNER: return ['owner', 'admin', 'user'];
        case ROLES.ADMIN: return ['admin', 'user'];
        default: return [];
    }
}
export function canEditUser(actorRole, targetRole) {
    return !!actorRole && HIERARCHY[actorRole] > HIERARCHY[targetRole];
}
