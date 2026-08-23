import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import * as tenantService from '../../services/tenant.service.js';
import { deleteAuthUser, setAuthUserName } from '../../services/auth-users.service.js';
import { getDb, json } from '../../lib/db.js';
import { ROLES, assignableRoles, hasRole, canEditUser } from '../../lib/roles.js';
import { PLATFORM_TENANT_ID } from '../../lib/constants.js';
import { requireRole, requireSameTenant } from '../../plugins/guards.js';
import { userCache } from '../../plugins/auth.plugin.js';
import { tenantCache } from '../../plugins/tenant.plugin.js';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { invalidateModelConfig, resolveTextModel } from '../../services/ai/model-config.js';
import type { AiProviderId } from '../../services/ai/contracts.js';
import type { TenantSettings, UserRole } from '../../types/index.js';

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
  demoExpiresAt: z.string().datetime().optional(),
});

const updateTenantSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/).optional(),
  plan: z.enum(['demo', 'starter', 'pro', 'enterprise']).optional(),
  isActive: z.boolean().optional(),
  demoExpiresAt: z.string().datetime().nullable().optional(),
  maxUsers: z.number().int().min(1).optional(),
  settings: z.record(z.unknown()).optional(),
  about: z.string().max(2000).nullable().optional(),
});

export async function tenantRoutes(fastify: FastifyInstance) {
  // POST /tenants — create tenant (super-admin only)
  fastify.post('/tenants', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const body = createTenantSchema.parse(request.body);
    const tenant = await tenantService.createTenant(body);
    return reply.status(201).send(tenant);
  });

  // GET /tenants — list all tenants (super-admin only)
  fastify.get('/tenants', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const tenants = await tenantService.listTenants();
    return reply.send(tenants);
  });

  // GET /tenants/me — current tenant info (any authenticated user)
  fastify.get('/tenants/me', async (request, reply) => {
    return reply.send(request.tenant);
  });

  // PATCH /tenants/me — owner/admin updates own tenant's about text
  fastify.patch('/tenants/me', { preHandler: [requireRole(ROLES.ADMIN)] }, async (request, reply) => {
    const schema = z.object({
      about: z.string().max(2000).nullable().optional(),
    });
    const { about } = schema.parse(request.body);
    // `null` clears the text; only `undefined` means the request never mentioned it. Writing
    // unconditionally would blank the field on any request that left it out — harmless while this is
    // the only column here, and a trap the moment a second one is added.
    if (about === undefined) return reply.send({ success: true });

    try {
      await getDb()
        .updateTable('tenants')
        .set({ about })
        .where('id', '=', request.tenant.id)
        .execute();
    } catch {
      throw createAppError('DB_ERROR', 'Failed to update organisation', 500);
    }

    tenantCache.delete(request.tenant.id);
    return reply.send({ success: true });
  });

  // PATCH /tenants/:id — update tenant (super-admin only)
  fastify.patch('/tenants/:id', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = updateTenantSchema.parse(request.body);
    const tenant = await tenantService.updateTenant(id, body);
    tenantCache.delete(id);
    return reply.send(tenant);
  });

  // PATCH /tenants/:id/platform-key — super-admin shares (or revokes) the platform
  // AI key with a tenant so a tenant without its own key falls back to ours.
  fastify.patch('/tenants/:id/platform-key', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { enabled } = z.object({ enabled: z.boolean() }).parse(request.body);
    const tenant = await tenantService.setPlatformKeySharing(id, enabled);
    tenantCache.delete(id);
    // Bust cached resolved credentials so the flag change takes effect immediately.
    aiApi.invalidateTenant(id);
    return reply.send(tenant);
  });

  // DELETE /tenants/:id — hard-delete tenant (super-admin only). Members survive
  // as unassigned; all other tenant data cascades away. Platform tenant is protected.
  fastify.delete('/tenants/:id', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const unassignedUserIds = await tenantService.deleteTenant(id);
    tenantCache.delete(id);
    // Bust the auth cache for former members so their next request resolves the
    // now-null tenant and shows the "workspace no longer exists" screen.
    for (const userId of unassignedUserIds) userCache.delete(userId);
    return reply.status(204).send();
  });
}

export async function tenantUserRoutes(fastify: FastifyInstance) {
  // GET /tenants/:id/users — superadmin sees any; owner/admin sees own
  fastify.get('/tenants/:id/users', { preHandler: [requireSameTenant()] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const users = await tenantService.listTenantUsers(id);
    return reply.send(users);
  });

  // POST /tenants/:id/users — invite user
  fastify.post('/tenants/:id/users', { preHandler: [requireSameTenant()] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!hasRole(request.user.role, ROLES.ADMIN)) {
      throw createAppError('FORBIDDEN', 'Admin or higher required to invite users', 403);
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
  fastify.patch('/tenants/:id/users/:userId', { preHandler: [requireSameTenant()] }, async (request, reply) => {
    const { id, userId } = request.params as { id: string; userId: string };

    if (!hasRole(request.user.role, ROLES.ADMIN)) {
      throw createAppError('FORBIDDEN', 'Admin or higher required to update users', 403);
    }

    const allowed = assignableRoles(request.user.role);
    const schema = z.object({
      isActive: z.boolean().optional(),
      role: z.enum(allowed as [UserRole, ...UserRole[]]).optional(),
      fullName: z.string().min(1).max(100).optional(),
      aboutMe: z.string().max(2000).nullable().optional(),
      confirmSuperadmin: z.boolean().optional(),
    });

    const { confirmSuperadmin, ...updates } = schema.parse(request.body);

    // Prevent self-lockout: a user cannot change their own role or deactivate
    // themselves (e.g. a super-admin demoting themselves out of the panel).
    if (userId === request.user.id) {
      if (updates.role !== undefined && updates.role !== request.user.role) {
        throw createAppError('FORBIDDEN', 'You cannot change your own role', 403);
      }
      if (updates.isActive === false) {
        throw createAppError('FORBIDDEN', 'You cannot deactivate yourself', 403);
      }
    }

    // Granting superadmin to a user who isn't one yet requires explicit
    // confirmation (double-check safeguard). Editing an existing superadmin's
    // other fields stays friction-free.
    if (updates.role === ROLES.SUPERADMIN) {
      const target = await getDb()
        .selectFrom('users')
        .select('role')
        .where('id', '=', userId)
        .executeTakeFirst() ?? null;
      const currentRole = target?.role;
      if (currentRole !== ROLES.SUPERADMIN && !confirmSuperadmin) {
        throw createAppError('CONFIRMATION_REQUIRED', 'Granting superadmin requires explicit confirmation', 400);
      }
    }

    const user = await tenantService.updateUser(id, userId, updates);
    userCache.delete(userId);
    return reply.send(user);
  });

  // DELETE /tenants/:id/users/:userId — remove a user from the tenant. Their
  // account survives as "unassigned" (tenant_id null); it is not deleted.
  // Owner+ only (admins cannot), can't remove yourself, and only users ranked
  // strictly below the caller (so an owner can't remove another owner).
  fastify.delete('/tenants/:id/users/:userId', { preHandler: [requireSameTenant()] }, async (request, reply) => {
    const { id, userId } = request.params as { id: string; userId: string };

    if (!hasRole(request.user.role, ROLES.OWNER)) {
      throw createAppError('FORBIDDEN', 'Owner or higher required to remove users', 403);
    }
    if (userId === request.user.id) {
      throw createAppError('FORBIDDEN', 'You cannot remove yourself from the tenant', 403);
    }

    let targetRow;
    try {
      targetRow = await getDb()
        .selectFrom('users')
        .select(['role', 'tenant_id'])
        .where('id', '=', userId)
        .executeTakeFirst() ?? null;
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
    if (!targetRow || targetRow.tenant_id !== id) {
      throw createAppError('NOT_FOUND', 'User not found in this tenant', 404);
    }
    if (!canEditUser(request.user.role, targetRow.role)) {
      throw createAppError('FORBIDDEN', 'You cannot remove a user with an equal or higher role', 403);
    }

    await tenantService.removeUserFromTenant(id, userId);
    userCache.delete(userId);
    return reply.status(204).send();
  });
}

export async function userSelfRoutes(fastify: FastifyInstance) {
  // GET /users/me — current user profile + role
  fastify.get('/users/me', async (request, reply) => {
    const row = await getDb()
      .selectFrom('users')
      .select(['id', 'tenant_id', 'email', 'full_name', 'role', 'about_me', 'company_name', 'language', 'created_at'])
      .where('id', '=', request.user.id)
      .executeTakeFirstOrThrow();

    return reply.send({
      id: request.user.id,
      email: request.user.email,
      role: request.user.role,
      tenantId: request.user.tenantId,
      fullName: row.full_name,
      aboutMe: row.about_me,
      companyName: row.company_name,
      language: row.language,
      createdAt: row.created_at.toISOString(),
    });
  });

  // PATCH /users/me — update own profile
  fastify.patch('/users/me', async (request, reply) => {
    const schema = z.object({
      fullName: z.string().min(1).max(100).optional(),
      aboutMe: z.string().max(2000).nullable().optional(),
      // The company this rep sells for. Self-service by design: it is their own name for their own
      // employer, and Train feeds it to the speech recogniser, so nobody should need an admin to fix
      // how it is spelled.
      companyName: z.string().max(100).nullable().optional(),
      language: z.enum(['en', 'de', 'ru', 'uk']).optional(),
    });
    const { fullName, aboutMe, companyName, language } = schema.parse(request.body);

    const updates: {
      full_name?: string;
      about_me?: string | null;
      company_name?: string | null;
      language?: 'en' | 'de' | 'ru' | 'uk';
    } = {};
    if (fullName !== undefined) updates.full_name = fullName;
    if (aboutMe !== undefined) updates.about_me = aboutMe;
    if (companyName !== undefined) updates.company_name = companyName;
    if (language !== undefined) updates.language = language;

    let row;
    try {
      row = Object.keys(updates).length > 0
        ? await getDb()
          .updateTable('users')
          .set(updates)
          .where('id', '=', request.user.id)
          .returning(['id', 'tenant_id', 'email', 'full_name', 'role', 'about_me', 'company_name', 'language', 'created_at'])
          .executeTakeFirstOrThrow()
        : await getDb()
          .selectFrom('users')
          .select(['id', 'tenant_id', 'email', 'full_name', 'role', 'about_me', 'company_name', 'language', 'created_at'])
          .where('id', '=', request.user.id)
          .executeTakeFirstOrThrow();
    } catch {
      throw createAppError('DB_ERROR', 'Failed to update profile', 500);
    }

    // The session cookie carries `auth_user.name`, not this row, so the header and the dashboard
    // greeting go on showing the old name until that table is told as well.
    if (fullName !== undefined) await setAuthUserName(request.user.id, fullName);

    return reply.send({
      id: row.id,
      email: row.email,
      role: row.role,
      tenantId: row.tenant_id,
      fullName: row.full_name,
      aboutMe: row.about_me,
      companyName: row.company_name,
      language: row.language,
      createdAt: row.created_at.toISOString(),
    });
  });

  // DELETE /users/me — delete own account
  fastify.delete('/users/me', async (request, reply) => {
    const userId = request.user.id;
    // Deleting the identity cascades to auth_session, auth_account and, via
    // users_id_auth_user_fk, the public.users row itself.
    try {
      await deleteAuthUser(userId);
    } catch {
      throw createAppError('DELETE_FAILED', 'Failed to delete account', 500);
    }
    userCache.delete(userId);
    return reply.status(204).send();
  });

  // PATCH /users/me/tenant — super-admin persistently switches their own active
  // tenant so they can enter any workspace. A null tenantId resets to the
  // platform tenant. Role is unchanged, so /superadmin access is retained.
  fastify.patch('/users/me/tenant', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const schema = z.object({ tenantId: z.string().uuid().nullable() });
    const { tenantId } = schema.parse(request.body);
    const targetId = tenantId ?? PLATFORM_TENANT_ID;

    let tenant;
    try {
      tenant = await getDb()
        .selectFrom('tenants')
        .select('id')
        .where('id', '=', targetId)
        .executeTakeFirst() ?? null;
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
    if (!tenant) throw createAppError('NOT_FOUND', 'Tenant not found', 404);

    try {
      await getDb()
        .updateTable('users')
        .set({ tenant_id: targetId })
        .where('id', '=', request.user.id)
        .execute();
    } catch {
      throw createAppError('DB_ERROR', 'Failed to switch tenant', 500);
    }

    userCache.delete(request.user.id);
    return reply.send({ tenantId: targetId });
  });
}

export async function adminUserRoutes(fastify: FastifyInstance) {
  // GET /admin/users — all users across all tenants (super-admin only)
  fastify.get('/admin/users', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const users = await tenantService.listAllUsers();
    return reply.send(users);
  });

  // POST /admin/users/:userId/assign — assign orphaned auth user to a tenant
  fastify.post('/admin/users/:userId/assign', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const { userId } = request.params as { userId: string };
    const schema = z.object({
      tenantId: z.string().uuid(),
      role: z.enum([ROLES.SUPERADMIN, ROLES.OWNER, ROLES.ADMIN, ROLES.USER]).default(ROLES.USER),
      fullName: z.string().min(1).optional(),
      confirmSuperadmin: z.boolean().optional(),
    });
    const body = schema.parse(request.body);
    // Assigning a user as superadmin requires explicit confirmation (double-check safeguard).
    if (body.role === ROLES.SUPERADMIN && !body.confirmSuperadmin) {
      throw createAppError('CONFIRMATION_REQUIRED', 'Assigning superadmin requires explicit confirmation', 400);
    }
    const user = await tenantService.assignOrphanedUser(userId, body.tenantId, body.role, body.fullName);
    userCache.delete(userId);
    return reply.status(201).send(user);
  });
}

// E8: every key is trimmed at the edge. A pasted key with a trailing space is a routine accident and
// used to produce a total, silent engine outage — the header value is illegal, so the request never
// leaves the process and the TTS fallback makes it sound like mere slowness.
export const aiKeysBodySchema = z.object({
  providers: z.array(z.object({
    provider: z.enum(['openai', 'openai-compatible', 'openai-compatible-train', 'cartesia', 'deepgram']),
    apiKey: z.string().trim().optional().nullable(),
    baseUrl: z.string().trim().optional().nullable(),
  })).optional(),
  apolloKey: z.string().trim().optional().nullable(),
});

/**
 * Maps the wire body onto the service's three-state contract: `undefined` = leave untouched,
 * `null` = delete, a string = store.
 *
 * `''` maps to `undefined`, not `null`: now that the schema trims, a whitespace-only key would
 * otherwise arrive as `''` and *delete* the tenant's credential. Deleting is the Keys modal's explicit
 * Clear action, which sends `null` — a blank field must never destroy a working key.
 */
export function normalizeAiKeysBody(body: z.infer<typeof aiKeysBodySchema>) {
  return {
    providers: body.providers?.map((provider) => ({
      ...provider,
      apiKey: provider.apiKey === '' ? undefined : provider.apiKey,
      baseUrl: provider.baseUrl === '' ? null : provider.baseUrl,
    })),
    apolloKey: body.apolloKey === '' ? null : body.apolloKey,
  };
}

/**
 * AI provider credentials, super-admin only.
 *
 * The guard was `OWNER` until the Phase 2 redesign removed the AI-settings tab
 * from Team Admin (roadmap §5.8). Removing the tab on its own would have taken
 * away the *button* and left the *capability* — a tenant owner could still call
 * these two routes — so "keys are platform-managed" would have been a claim
 * rather than a fact.
 *
 * The super-admin path is unaffected: `requireSameTenant()` exempts superadmins
 * explicitly, so the admin panel's per-tenant keys modal keeps working across
 * tenants exactly as before.
 */
export async function aiKeyRoutes(fastify: FastifyInstance) {
  // GET /tenants/:id/ai-keys — check which keys are set (masked)
  fastify.get('/tenants/:id/ai-keys', { preHandler: [requireSameTenant(), requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const status = await tenantService.getTenantAiKeyStatus(id);
    return reply.send(status);
  });

  // PUT /tenants/:id/ai-keys — set tenant AI provider keys
  fastify.put('/tenants/:id/ai-keys', { preHandler: [requireSameTenant(), requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const keys = normalizeAiKeysBody(aiKeysBodySchema.parse(request.body));

    // E8: prove each new key before storing it. Only a definitive provider rejection blocks the save,
    // and it must be a 4xx — error-handler.ts rewrites 5xx messages to "Internal error" in production,
    // which would leave the admin staring at a key that silently cannot work.
    for (const provider of keys.providers ?? []) {
      if (typeof provider.apiKey !== 'string') continue;
      const check = await aiApi.verifyCredentials(provider.provider, provider.apiKey, provider.baseUrl ?? undefined);
      if (check.outcome === 'rejected') {
        throw createAppError('AI_PROVIDER_AUTH_FAILED', `${provider.provider}: ${check.message}`, 400);
      }
    }

    await tenantService.setTenantAiKeys(id, keys);
    // Bust cached decrypted keys + SDK clients for this tenant so next request picks up new keys.
    aiApi.invalidateTenant(id);
    return reply.send({ success: true });
  });
}

// A model id is opaque to us — OpenAI names it `gpt-5.6-luna`, OpenRouter names it
// `anthropic/claude-opus-4.5:floor` — so it is length-bounded and non-empty, and nothing more.
// Validating a shape here would only mean rejecting whichever provider names models differently next.
const modelIdSchema = z.string().trim().min(1).max(120);

const modelConfigBodySchema = z.object({
  text: z.object({
    // '' clears the override and returns the slot to the env default. Null would work equally well;
    // the form sends an empty input, so '' is the shape that arrives.
    model: z.string().trim().max(120),
    // Tried in order after the primary model errors. Capped because a long chain turns one slow
    // request into several sequential ones — the Train TTFB budget has no room for that.
    fallbacks: z.array(modelIdSchema).max(3).default([]),
    sort: z.enum(['price', 'throughput']).nullable().default(null),
  }),
});

/**
 * A vendor-prefixed id (`deepseek/deepseek-v4-flash-0731`) is an OpenRouter address, and the
 * official OpenAI adapter cannot resolve one — it posts the whole string to api.openai.com and gets
 * 404 model_not_found. That is not a 401, so it surfaces as the generic "The OpenAI request failed."
 * and takes an SSH session to diagnose. It has already happened once on staging.
 *
 * So the pairing is checked at the point of choice instead: the model and the provider are only
 * meaningful together, and this route is the only place that knows both.
 */
export function routingMismatch(model: string, provider: AiProviderId): string | null {
  if (!model.includes('/')) return null;
  if (provider === 'openai-compatible') return null;
  return `"${model}" is a vendor-prefixed model id, which only an OpenAI-compatible endpoint such as OpenRouter can resolve. This gateway's text provider is "${provider}" (AI_TEXT_PROVIDER), which would reject it with 404 model_not_found. Set AI_TEXT_PROVIDER=openai-compatible and point the Compatible Chat Endpoint at your provider, or use a bare model id.`;
}

export async function modelConfigRoutes(fastify: FastifyInstance) {
  /**
   * GET /admin/model-config — the text model the gateway is running right now.
   *
   * `source` distinguishes "nobody has chosen" from "somebody chose the default", which is the
   * difference between an env change taking effect on the next deploy and being silently overridden.
   * `provider` travels with it because a model id is only valid for one — the admin choosing a model
   * cannot see AI_TEXT_PROVIDER, and picking blind is exactly how staging broke.
   */
  fastify.get('/admin/model-config', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (_request, reply) => {
    const text = await resolveTextModel();
    return reply.send({ text, provider: aiApi.providerFor('text') });
  });

  // PUT /admin/model-config — platform-wide, stored on the platform tenant's settings.
  fastify.put('/admin/model-config', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const body = modelConfigBodySchema.parse(request.body);

    // Reject a model this gateway provably cannot call, rather than storing it and letting every
    // generation 502. Checked for the fallbacks too: one bad entry in the chain is a dead retry.
    const provider = aiApi.providerFor('text');
    for (const candidate of [body.text.model, ...body.text.fallbacks].filter(Boolean)) {
      const problem = routingMismatch(candidate, provider);
      if (problem) throw createAppError('VALIDATION_ERROR', problem, 400);
    }

    const text = {
      ...(body.text.model ? { model: body.text.model } : {}),
      ...(body.text.fallbacks.length ? { fallbacks: body.text.fallbacks } : {}),
      ...(body.text.sort ? { sort: body.text.sort } : {}),
    };

    let settings: TenantSettings;
    try {
      const row = await getDb()
        .selectFrom('tenants')
        .select('settings')
        .where('id', '=', PLATFORM_TENANT_ID)
        .executeTakeFirst();
      // Read-modify-write of the whole settings blob: `settings` is one jsonb column, so writing
      // only `aiModels` would drop features/demoLimits/theme with it.
      settings = { ...(row?.settings ?? {}), aiModels: Object.keys(text).length ? { text } : undefined };
      await getDb()
        .updateTable('tenants')
        // json() is mandatory for every jsonb write — see CLAUDE.md; without it node-postgres
        // serialises this as a Postgres array literal.
        .set({ settings: json(settings) })
        .where('id', '=', PLATFORM_TENANT_ID)
        .execute();
    } catch {
      throw createAppError('DB_ERROR', 'Failed to update model configuration', 500);
    }

    tenantCache.delete(PLATFORM_TENANT_ID);
    // Without this the change waits out the 60 s TTL and looks like it did nothing.
    invalidateModelConfig();
    return reply.send({ text: await resolveTextModel(), provider });
  });
}
