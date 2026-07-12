import type { FastifyRequest, FastifyReply } from 'fastify';
import type { UserRole } from '../types/index.js';
import { hasRole, ROLES } from '../lib/roles.js';
import { createAppError } from '../types/index.js';

type PreHandler = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

export function requireRole(minRole: UserRole): PreHandler {
  return async (request) => {
    if (!hasRole(request.user.role, minRole)) {
      throw createAppError('FORBIDDEN', 'Insufficient permissions', 403);
    }
  };
}

// Requires the caller's tenant to have a feature flag enabled (settings.features).
// Super-admins always pass, so they retain access even for tenants with the flag off.
export function requireFeature(flag: string): PreHandler {
  return async (request) => {
    if (request.user.role === ROLES.SUPERADMIN) return;
    if (request.tenant?.settings?.features?.[flag] === true) return;
    throw createAppError('FEATURE_DISABLED', 'This feature is not enabled for your workspace', 403);
  };
}

// Requires request.params.id to match user's tenant, unless superadmin
export function requireSameTenant(): PreHandler {
  return async (request) => {
    const { id } = request.params as { id: string };
    if (request.user.role !== ROLES.SUPERADMIN && request.user.tenantId !== id) {
      throw createAppError('FORBIDDEN', 'Cross-tenant access denied', 403);
    }
  };
}

// Asserts JWT tenant matches the resolved request.tenant (AI routes)
export function requireTenantConsistency(): PreHandler {
  return async (request) => {
    if (request.user.tenantId !== request.tenant.id) {
      throw createAppError('FORBIDDEN', 'Tenant mismatch', 403);
    }
  };
}
