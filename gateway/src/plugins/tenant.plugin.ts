import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { supabaseAdmin } from '../lib/supabase.js';
import type { TenantContext, TenantPlan, AiProvider } from '../types/index.js';
import { DEFAULT_DEMO_LIMITS } from '../types/index.js';

export const tenantPlugin = fp(async (fastify: FastifyInstance) => {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.url === '/health') return;
    // Auth plugin runs first; if user is not set we skip (auth plugin already replied with 401)
    if (!request.user) return;

    // Super-admin resolves against their assigned tenant (platform tenant)
    // Falls through to the normal tenant lookup below

    const { data: tenant, error } = await supabaseAdmin
      .from('tenants')
      .select('*')
      .eq('id', request.user.tenantId)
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

    request.tenant = {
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
  });
});
