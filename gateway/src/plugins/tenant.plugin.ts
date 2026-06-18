import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { supabaseAdmin } from '../lib/supabase.js';
import { createTtlCache } from '../lib/cache.js';
import type { TenantContext, TenantPlan, AiProvider } from '../types/index.js';
import { DEFAULT_DEMO_LIMITS } from '../types/index.js';

// Keyed by tenantId; TTL 45 s — busted on known tenant mutations.
export const tenantCache = createTtlCache<string, TenantContext>(45_000);

export const tenantPlugin = fp(async (fastify: FastifyInstance) => {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.url === '/health') return;
    // Auth plugin runs first; if user is not set we skip (auth plugin already replied with 401)
    if (!request.user) return;

    // Super-admin resolves against their assigned tenant (platform tenant)
    // Falls through to the normal tenant lookup below

    const tenantId = request.user.tenantId;
    let tenantCtx = tenantCache.get(tenantId);

    if (!tenantCtx) {
      const { data: tenant, error } = await supabaseAdmin
        .from('tenants')
        .select('*')
        .eq('id', tenantId)
        .single();

      if (error || !tenant) {
        return reply.status(403).send({
          error: { code: 'TENANT_NOT_FOUND', message: 'Tenant not found or inactive' },
        });
      }

      if (!tenant.is_active) {
        return reply.status(403).send({
          error: { code: 'TENANT_INACTIVE', message: 'Tenant account is inactive' },
        });
      }

      const settings = (tenant.settings as TenantContext['settings']) ?? {};
      const demoLimits = {
        ...DEFAULT_DEMO_LIMITS,
        ...settings.demoLimits,
      };

      tenantCtx = {
        id: tenant.id as string,
        name: tenant.name as string,
        slug: tenant.slug as string,
        plan: tenant.plan as TenantPlan,
        isActive: tenant.is_active as boolean,
        demoExpiresAt: tenant.demo_expires_at as string | null,
        maxUsers: tenant.max_users as number,
        aiProvider: tenant.ai_provider as AiProvider,
        settings,
        demoLimits,
        about: (tenant.about as string | null) ?? null,
      };

      tenantCache.set(tenantId, tenantCtx);
    }

    request.tenant = tenantCtx;
  });
});
