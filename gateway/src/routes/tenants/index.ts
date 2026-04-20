import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import * as tenantService from '../../services/tenant.service.js';
import { supabaseAdmin } from '../../lib/supabase.js';

const createTenantSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9-]+$/),
  plan: z.enum(['demo', 'starter', 'pro', 'enterprise']).default('demo'),
  ownerEmail: z.string().email(),
  ownerName: z.string().min(2),
  maxUsers: z.number().int().min(1).default(5),
  aiProvider: z.enum(['openai', 'gemini', 'anthropic']).default('openai'),
  demoExpiresAt: z.string().datetime().optional(),
});

const updateTenantSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/).optional(),
  plan: z.enum(['demo', 'starter', 'pro', 'enterprise']).optional(),
  isActive: z.boolean().optional(),
  demoExpiresAt: z.string().datetime().nullable().optional(),
  maxUsers: z.number().int().min(1).optional(),
  aiProvider: z.enum(['openai', 'gemini', 'anthropic']).optional(),
  settings: z.record(z.unknown()).optional(),
  about: z.string().max(2000).nullable().optional(),
});

function requireSuperAdmin(request: { user: { role: string } }, reply: { status: (n: number) => { send: (b: unknown) => void } }) {
  if (request.user.role !== 'superadmin') {
    reply.status(403).send({
      error: { code: 'FORBIDDEN', message: 'Super-admin access required' },
    });
    return false;
  }
  return true;
}

type UserRole = 'superadmin' | 'owner' | 'admin' | 'user';

// Roles that actorRole is allowed to assign
function assignableRoles(actorRole: string): UserRole[] {
  switch (actorRole) {
    case 'superadmin': return ['superadmin', 'owner', 'admin', 'user'];
    case 'owner':      return ['owner', 'admin', 'user'];
    case 'admin':      return ['admin', 'user'];
    default:           return [];
  }
}

export async function tenantRoutes(fastify: FastifyInstance) {
  // POST /tenants — create tenant (super-admin only)
  fastify.post('/tenants', async (request, reply) => {
    if (!requireSuperAdmin(request, reply)) return;

    const body = createTenantSchema.parse(request.body);
    const tenant = await tenantService.createTenant(body);
    return reply.status(201).send(tenant);
  });

  // GET /tenants — list all tenants (super-admin only)
  fastify.get('/tenants', async (request, reply) => {
    if (!requireSuperAdmin(request, reply)) return;

    const tenants = await tenantService.listTenants();
    return reply.send(tenants);
  });

  // GET /tenants/me — current tenant info (any authenticated user)
  fastify.get('/tenants/me', async (request, reply) => {
    return reply.send(request.tenant);
  });

  // PATCH /tenants/me — owner/admin updates own tenant's about text
  fastify.patch('/tenants/me', async (request, reply) => {
    if (!['superadmin', 'owner', 'admin'].includes(request.user.role)) {
      throw createAppError('FORBIDDEN', 'Access denied', 403);
    }

    const schema = z.object({
      about: z.string().max(2000).nullable().optional(),
    });
    const { about } = schema.parse(request.body);

    const { error } = await supabaseAdmin
      .from('tenants')
      .update({ about })
      .eq('id', request.user.tenantId);

    if (error) throw createAppError('DB_ERROR', 'Failed to update organisation', 500);

    return reply.send({ success: true });
  });

  // PATCH /tenants/:id — update tenant (super-admin only)
  fastify.patch('/tenants/:id', async (request, reply) => {
    if (!requireSuperAdmin(request, reply)) return;

    const { id } = request.params as { id: string };
    const body = updateTenantSchema.parse(request.body);
    const tenant = await tenantService.updateTenant(id, body);
    return reply.send(tenant);
  });
}

export async function tenantUserRoutes(fastify: FastifyInstance) {
  // GET /tenants/:id/users
  fastify.get('/tenants/:id/users', async (request, reply) => {
    const { id } = request.params as { id: string };

    // Super-admin can see any tenant; tenant admin/owner can see their own
    if (request.user.role !== 'superadmin' && request.user.tenantId !== id) {
      throw createAppError('FORBIDDEN', 'Access denied', 403);
    }

    const users = await tenantService.listTenantUsers(id);
    return reply.send(users);
  });

  // POST /tenants/:id/users — invite user
  fastify.post('/tenants/:id/users', async (request, reply) => {
    const { id } = request.params as { id: string };

    const canInvite =
      request.user.role === 'superadmin' ||
      (request.user.tenantId === id && ['owner', 'admin'].includes(request.user.role));
    if (!canInvite) {
      throw createAppError('FORBIDDEN', 'Access denied', 403);
    }

    const allowed = assignableRoles(request.user.role);
    const schema = z.object({
      email: z.string().email(),
      fullName: z.string().min(2),
      role: z.enum(allowed as [UserRole, ...UserRole[]]).default('user'),
    });

    const { email, fullName, role } = schema.parse(request.body);
    const user = await tenantService.inviteUser(id, email, fullName, role);
    return reply.status(201).send(user);
  });

  // PATCH /tenants/:id/users/:userId — activate/deactivate user or change role
  fastify.patch('/tenants/:id/users/:userId', async (request, reply) => {
    const { id, userId } = request.params as { id: string; userId: string };

    const canUpdate =
      request.user.role === 'superadmin' ||
      (request.user.tenantId === id && ['owner', 'admin'].includes(request.user.role));
    if (!canUpdate) {
      throw createAppError('FORBIDDEN', 'Access denied', 403);
    }

    const allowed = assignableRoles(request.user.role);
    const schema = z.object({
      isActive: z.boolean().optional(),
      role: z.enum(allowed as [UserRole, ...UserRole[]]).optional(),
      fullName: z.string().min(1).max(100).optional(),
      aboutMe: z.string().max(2000).nullable().optional(),
    });

    const updates = schema.parse(request.body);
    const user = await tenantService.updateUser(id, userId, updates);
    return reply.send(user);
  });
}

export async function userSelfRoutes(fastify: FastifyInstance) {
  // GET /users/me — current user profile + role
  fastify.get('/users/me', async (request, reply) => {
    const { data } = await supabaseAdmin
      .from('users')
      .select('id, tenant_id, email, full_name, role, about_me, created_at')
      .eq('id', request.user.id)
      .single();

    const row = data as Record<string, unknown> | null;
    return reply.send({
      id: request.user.id,
      email: request.user.email,
      role: request.user.role,
      tenantId: request.user.tenantId,
      fullName: row?.full_name ?? null,
      aboutMe: row?.about_me ?? null,
      createdAt: row?.created_at ?? null,
    });
  });

  // PATCH /users/me — update own profile
  fastify.patch('/users/me', async (request, reply) => {
    const schema = z.object({
      fullName: z.string().min(1).max(100).optional(),
      aboutMe: z.string().max(2000).nullable().optional(),
    });
    const { fullName, aboutMe } = schema.parse(request.body);

    const updates: Record<string, unknown> = {};
    if (fullName !== undefined) updates.full_name = fullName;
    if (aboutMe !== undefined) updates.about_me = aboutMe;

    const { data, error } = await supabaseAdmin
      .from('users')
      .update(updates)
      .eq('id', request.user.id)
      .select('id, tenant_id, email, full_name, role, about_me, created_at')
      .single();

    if (error) throw createAppError('DB_ERROR', 'Failed to update profile', 500);

    const row = data as Record<string, unknown>;
    return reply.send({
      id: row.id,
      email: row.email,
      role: row.role,
      tenantId: row.tenant_id,
      fullName: row.full_name,
      aboutMe: row.about_me,
      createdAt: row.created_at,
    });
  });

  // DELETE /users/me — delete own account
  fastify.delete('/users/me', async (request, reply) => {
    await supabaseAdmin.from('users').delete().eq('id', request.user.id);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(request.user.id);
    if (error) throw createAppError('DELETE_FAILED', 'Failed to delete account', 500);
    return reply.status(204).send();
  });
}

export async function adminUserRoutes(fastify: FastifyInstance) {
  // GET /admin/users — all users across all tenants (super-admin only)
  fastify.get('/admin/users', async (request, reply) => {
    if (request.user.role !== 'superadmin') {
      throw createAppError('FORBIDDEN', 'Super-admin access required', 403);
    }
    const users = await tenantService.listAllUsers();
    return reply.send(users);
  });

  // POST /admin/users/:userId/assign — assign orphaned auth user to a tenant
  fastify.post('/admin/users/:userId/assign', async (request, reply) => {
    if (request.user.role !== 'superadmin') {
      throw createAppError('FORBIDDEN', 'Super-admin access required', 403);
    }
    const { userId } = request.params as { userId: string };
    const schema = z.object({
      tenantId: z.string().uuid(),
      role: z.enum(['superadmin', 'owner', 'admin', 'user']).default('user'),
      fullName: z.string().min(1).optional(),
    });
    const body = schema.parse(request.body);
    const user = await tenantService.assignOrphanedUser(userId, body.tenantId, body.role, body.fullName);
    return reply.status(201).send(user);
  });
}

export async function aiKeyRoutes(fastify: FastifyInstance) {
  // GET /tenants/:id/ai-keys — check which keys are set (masked)
  fastify.get('/tenants/:id/ai-keys', async (request, reply) => {
    const { id } = request.params as { id: string };
    if (
      request.user.role !== 'superadmin' &&
      (request.user.tenantId !== id || !['owner'].includes(request.user.role))
    ) {
      throw createAppError('FORBIDDEN', 'Access denied', 403);
    }
    const status = await tenantService.getTenantAiKeyStatus(id);
    return reply.send(status);
  });

  // PUT /tenants/:id/ai-keys — set tenant AI provider keys
  fastify.put('/tenants/:id/ai-keys', async (request, reply) => {
    const { id } = request.params as { id: string };

    if (
      request.user.role !== 'superadmin' &&
      (request.user.tenantId !== id || !['owner'].includes(request.user.role))
    ) {
      throw createAppError('FORBIDDEN', 'Only the tenant owner can update AI keys', 403);
    }

    const schema = z.object({
      openaiKey: z.string().optional(),
      geminiKey: z.string().optional(),
      anthropicKey: z.string().optional(),
    });

    const keys = schema.parse(request.body);
    await tenantService.setTenantAiKeys(id, keys);
    return reply.send({ success: true });
  });
}
