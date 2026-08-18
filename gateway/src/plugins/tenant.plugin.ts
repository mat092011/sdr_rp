import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createTtlCache } from '../lib/cache.js';
import { ROLES } from '../lib/roles.js';
import { PLATFORM_TENANT_ID } from '../lib/constants.js';
import { getDb } from '../lib/db.js';
import type { TenantContext, TenantPlan } from '../types/index.js';
import { DEFAULT_DEMO_LIMITS } from '../types/index.js';

// Keyed by tenantId; TTL 45 s — busted on known tenant mutations.
export const tenantCache = createTtlCache<string, TenantContext>(45_000);

type ResolveResult =
  | { ctx: TenantContext }
  | { errorCode: 'TENANT_NOT_FOUND' | 'TENANT_INACTIVE' };

// Load a tenant (from cache or DB) and build its context. Returns an error code
// instead of a context when the tenant is missing or inactive.
async function resolveTenant(tenantId: string): Promise<ResolveResult> {
  const cached = tenantCache.get(tenantId);
  if (cached) return { ctx: cached };

  let tenant;
  try {
    tenant = await getDb()
      .selectFrom('tenants')
      .selectAll()
      .where('id', '=', tenantId)
      .executeTakeFirstOrThrow();
  } catch {
    return { errorCode: 'TENANT_NOT_FOUND' };
  }

  if (!tenant.is_active) return { errorCode: 'TENANT_INACTIVE' };

  const settings = (tenant.settings as TenantContext['settings']) ?? {};
  const demoLimits = {
    ...DEFAULT_DEMO_LIMITS,
    ...settings.demoLimits,
  };

  const ctx: TenantContext = {
    id: tenant.id as string,
    name: tenant.name as string,
    slug: tenant.slug as string,
    plan: tenant.plan as TenantPlan,
    isActive: tenant.is_active as boolean,
    demoExpiresAt: tenant.demo_expires_at?.toISOString() ?? null,
    maxUsers: tenant.max_users as number,
    settings,
    demoLimits,
    about: (tenant.about as string | null) ?? null,
    companyName: (tenant.company_name as string | null) ?? null,
  };

  tenantCache.set(tenantId, ctx);
  return { ctx };
}

export const tenantPlugin = fp(async (fastify: FastifyInstance) => {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.url === '/health') return;
    // Auth plugin runs first; if user is not set we skip (auth plugin already replied with 401)
    if (!request.user) return;

    const isSuperadmin = request.user.role === ROLES.SUPERADMIN;

    // Unassigned user (tenant was deleted). Super-admins fall back to the
    // platform tenant so they can never be locked out; everyone else is told
    // their workspace no longer exists.
    let tenantId = request.user.tenantId;
    if (!tenantId) {
      if (!isSuperadmin) {
        return reply.status(403).send({
          error: { code: 'TENANT_UNASSIGNED', message: 'You are no longer assigned to a workspace' },
        });
      }
      tenantId = PLATFORM_TENANT_ID;
    }

    let result = await resolveTenant(tenantId);

    // A super-admin whose assigned tenant was deleted/deactivated falls back to
    // the platform tenant rather than being locked out.
    if (!('ctx' in result) && isSuperadmin && tenantId !== PLATFORM_TENANT_ID) {
      tenantId = PLATFORM_TENANT_ID;
      result = await resolveTenant(tenantId);
    }

    if (!('ctx' in result)) {
      const code = result.errorCode;
      const message =
        code === 'TENANT_INACTIVE' ? 'Tenant account is inactive' : 'Tenant not found or inactive';
      return reply.status(403).send({ error: { code, message } });
    }

    request.tenant = result.ctx;
    // Reflect the effective tenant so downstream guards (e.g. requireTenantConsistency) hold.
    request.user.tenantId = tenantId;
  });
});
