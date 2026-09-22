import { getDb } from '../lib/db.js';
import { encrypt } from './encryption.js';
import {
  createInvitedUser,
  deleteAuthUser,
  getAuthUser,
  listOrphanedAuthUsers,
  sendInviteLink,
} from './auth-users.service.js';
import { createAppError } from '../types/index.js';
import { PLATFORM_TENANT_ID } from '../lib/constants.js';
import { config } from '../config.js';
import { validateProviderBaseUrl } from './ai/endpoint-security.js';
import { platformKeyAvailable } from './ai/credentials.js';
import { countConsecutiveTtsFallbacks, tenantsWithRecentTtsFallback } from './usage.service.js';
import type { AiCredentialProviderId } from './ai/contracts.js';
import type { Selectable, Updateable } from 'kysely';
import type { TenantTable, UserTable } from '../types/db.js';
import type { TenantPlan, TenantSettings, UserRole } from '../types/index.js';

type TenantRow = Selectable<TenantTable>;

function mapTenant(t: TenantRow) {
  return {
    id: t.id,
    name: t.name,
    slug: t.slug,
    plan: t.plan,
    isActive: t.is_active,
    demoExpiresAt: t.demo_expires_at?.toISOString() ?? null,
    maxUsers: t.max_users,
    settings: t.settings,
    about: t.about ?? null,
    createdAt: t.created_at.toISOString(),
  };
}

function mapUser(u: Selectable<UserTable>) {
  return {
    id: u.id,
    tenantId: u.tenant_id,
    email: u.email,
    fullName: u.full_name,
    role: u.role,
    isActive: u.is_active,
    lastSeenAt: u.last_seen_at?.toISOString() ?? null,
    createdAt: u.created_at.toISOString(),
  };
}

export interface CreateTenantParams {
  name: string;
  slug: string;
  plan?: 'demo' | 'starter' | 'pro' | 'enterprise';
  ownerEmail: string;
  ownerName: string;
  maxUsers?: number;
  demoExpiresAt?: string;
}

export async function createTenant(params: CreateTenantParams) {
  const { name, slug, plan = 'demo', ownerEmail, ownerName, maxUsers = 5 } = params;

  const demoExpiresAt =
    plan === 'demo'
      ? (params.demoExpiresAt ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString())
      : null;

  // Create tenant
  let tenant: Selectable<TenantTable>;
  try {
    tenant = await getDb()
      .insertInto('tenants')
      .values({ name, slug, plan, max_users: maxUsers, demo_expires_at: demoExpiresAt })
      .returningAll()
      .executeTakeFirstOrThrow();
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      throw createAppError('SLUG_TAKEN', `Tenant slug '${slug}' is already taken`, 409);
    }
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  // Create the owner's identity (invite email is sent once the users row exists)
  let ownerId: string;
  try {
    ownerId = await createInvitedUser(ownerEmail, ownerName);
  } catch (error) {
    // Rollback tenant creation
    try {
      await getDb().deleteFrom('tenants').where('id', '=', tenant.id).execute();
    } catch {
      // Preserve the original auth failure if the compensating cleanup also fails.
    }
    throw error;
  }

  // Create user row linked to tenant
  try {
    await getDb()
      .insertInto('users')
      .values({
        id: ownerId,
        tenant_id: tenant.id,
        email: ownerEmail,
        full_name: ownerName,
        role: 'owner',
      })
      .execute();
  } catch (error) {
    // Roll back both prior steps so a failed users insert leaves no orphaned
    // tenant row and no orphaned auth user.
    try {
      await getDb().deleteFrom('tenants').where('id', '=', tenant.id).execute();
    } catch {
      // Preserve the users insert failure and continue cleaning up the auth user.
    }
    await deleteAuthUser(ownerId);
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  // Sent last so a failed send never leaves a half-created tenant behind; the
  // owner can always be re-invited from the admin UI.
  await sendInviteLink(ownerEmail);

  return mapTenant(tenant);
}

export async function listTenants() {
  let rows;
  try {
    rows = await getDb()
      .selectFrom('tenants')
      .leftJoin('users', 'users.tenant_id', 'tenants.id')
      .selectAll('tenants')
      .select((eb) => eb.fn.count('users.id').as('user_count'))
      .groupBy('tenants.id')
      .orderBy('tenants.created_at', 'desc')
      .execute();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  // E8: one extra query for the whole list, not one per tenant. A read-only diagnostic must never be
  // able to break the admin screen it annotates.
  const fallingBack = await tenantsWithRecentTtsFallback().catch(() => new Set<string>());

  // `userCount` flat, beside `ttsFallingBack`. It used to travel as `users: [{ count }]` — a
  // one-element array shaped for PostgREST's embedded-resource form, which nothing has returned
  // since the Kysely migration. The single consumer had to cast a `Tenant` through `unknown` to
  // read a field the type never declared.
  return rows.map(({ user_count, ...tenant }) => ({
    ...mapTenant(tenant),
    userCount: Number(user_count),
    ttsFallingBack: fallingBack.has(tenant.id),
  }));
}

export async function updateTenant(
  id: string,
  updates: Partial<{
    name: string;
    slug: string;
    plan: string;
    isActive: boolean;
    demoExpiresAt: string | null;
    maxUsers: number;
    settings: Record<string, unknown>;
    about: string | null;
  }>,
) {
  const dbUpdates: Updateable<TenantTable> = {};
  if (updates.name !== undefined) dbUpdates.name = updates.name;
  if (updates.slug !== undefined) dbUpdates.slug = updates.slug;
  if (updates.plan !== undefined) dbUpdates.plan = updates.plan as TenantPlan;
  if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
  if (updates.demoExpiresAt !== undefined) dbUpdates.demo_expires_at = updates.demoExpiresAt;
  if (updates.maxUsers !== undefined) dbUpdates.max_users = updates.maxUsers;
  if (updates.settings !== undefined) dbUpdates.settings = updates.settings as TenantSettings;
  if (updates.about !== undefined) dbUpdates.about = updates.about;

  let tenant;
  try {
    tenant = Object.keys(dbUpdates).length > 0
      ? await getDb()
        .updateTable('tenants')
        .set(dbUpdates)
        .where('id', '=', id)
        .returningAll()
        .executeTakeFirstOrThrow()
      : await getDb()
        .selectFrom('tenants')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }
  return mapTenant(tenant);
}

// Hard-delete a tenant. The FK on users.tenant_id is ON DELETE SET NULL, so its
// members survive as "unassigned"; every other tenant-scoped table cascades
// away. Returns the ids of the users left unassigned so callers can bust their
// auth caches. The platform tenant can never be deleted.
export async function deleteTenant(id: string): Promise<string[]> {
  if (id === PLATFORM_TENANT_ID) {
    throw createAppError('FORBIDDEN', 'The platform tenant cannot be deleted', 403);
  }

  let members;
  try {
    members = await getDb()
      .selectFrom('users')
      .select('id')
      .where('tenant_id', '=', id)
      .execute();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  try {
    await getDb().deleteFrom('tenants').where('id', '=', id).execute();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  return members.map((member) => member.id);
}

export async function listTenantUsers(tenantId: string) {
  let users;
  try {
    users = await getDb()
      .selectFrom('users')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .orderBy('created_at', 'desc')
      .execute();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }
  return users.map(mapUser);
}

export async function inviteUser(tenantId: string, email: string, fullName: string, role: string) {
  let tenantRow;
  try {
    tenantRow = await getDb()
      .selectFrom('tenants')
      .select('max_users')
      .where('id', '=', tenantId)
      .executeTakeFirstOrThrow();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  let seatCount: number | null;
  try {
    const countRow = await getDb()
      .selectFrom('users')
      .select((eb) => eb.fn.countAll().as('count'))
      .where('tenant_id', '=', tenantId)
      .where('is_active', 'is not', false)
      .executeTakeFirstOrThrow();
    seatCount = Number(countRow.count);
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  const maxUsers = tenantRow.max_users;
  if (seatCount !== null && seatCount >= maxUsers) {
    throw createAppError(
      'MAX_USERS_REACHED',
      `Seat limit reached (${seatCount}/${maxUsers}). Deactivate a user or upgrade the plan.`,
      403,
    );
  }

  const authUserId = await createInvitedUser(email, fullName);

  let user;
  try {
    user = await getDb()
      .insertInto('users')
      .values({
        id: authUserId,
        tenant_id: tenantId,
        email,
        full_name: fullName,
        role: role as UserRole,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  } catch (error) {
    // Don't strand an identity with no membership row.
    await deleteAuthUser(authUserId);
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  await sendInviteLink(email);
  return mapUser(user);
}

export async function updateUser(
  tenantId: string,
  userId: string,
  updates: { isActive?: boolean; role?: string; fullName?: string; aboutMe?: string | null },
) {
  const dbUpdates: Updateable<UserTable> = {};
  if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
  if (updates.role !== undefined) dbUpdates.role = updates.role as UserRole;
  if (updates.fullName !== undefined) dbUpdates.full_name = updates.fullName;
  if (updates.aboutMe !== undefined) dbUpdates.about_me = updates.aboutMe;

  let user;
  try {
    user = Object.keys(dbUpdates).length > 0
      ? await getDb()
        .updateTable('users')
        .set(dbUpdates)
        .where('id', '=', userId)
        .where('tenant_id', '=', tenantId)
        .returningAll()
        .executeTakeFirstOrThrow()
      : await getDb()
        .selectFrom('users')
        .selectAll()
        .where('id', '=', userId)
        .where('tenant_id', '=', tenantId)
        .executeTakeFirstOrThrow();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }
  return mapUser(user);
}

export async function getTenantAiKeyStatus(tenantId: string) {
  let rows;
  let apolloData;
  let tenantData;
  try {
    [rows, apolloData, tenantData] = await Promise.all([
      getDb()
        .selectFrom('tenant_ai_provider_credentials')
        .select(['provider', 'base_url'])
        .where('tenant_id', '=', tenantId)
        .execute(),
      getDb()
        .selectFrom('tenant_ai_keys')
        .select('apollo_key_enc')
        .where('tenant_id', '=', tenantId)
        .executeTakeFirst()
        .then((row) => row ?? null),
      getDb()
        .selectFrom('tenants')
        .select('settings')
        .where('id', '=', tenantId)
        .executeTakeFirst()
        .then((row) => row ?? null),
    ]);
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  // Read-only diagnostic: a failure here must not break the Keys screen.
  const ttsFallbackRun = await countConsecutiveTtsFallbacks(tenantId).catch(() => 0);

  const byProvider = new Map(rows.map((row) => [row.provider, row]));
  // The platform key is only a real fallback for a tenant the super-admin has opted in,
  // and only when a shared key actually exists (stored on the `platform` tenant, or env).
  const shareEnabled = tenantData?.settings?.features?.usePlatformAiKey === true;
  const [platformOpenAi, platformCompatible, platformTrain, platformCartesia, platformDeepgram] = shareEnabled
    ? await Promise.all([
        platformKeyAvailable('openai'),
        platformKeyAvailable('openai-compatible'),
        platformKeyAvailable('openai-compatible-train'),
        platformKeyAvailable('cartesia'),
        platformKeyAvailable('deepgram'),
      ])
    : [false, false, false, false, false];
  const platformByProvider: Record<AiCredentialProviderId, boolean> = {
    openai: platformOpenAi,
    'openai-compatible': platformCompatible,
    'openai-compatible-train': platformTrain,
    cartesia: platformCartesia,
    deepgram: platformDeepgram,
  };
  return {
    providers: (['openai', 'openai-compatible', 'openai-compatible-train', 'cartesia', 'deepgram'] as const).map((provider) => {
      const row = byProvider.get(provider);
      // E13: the Train slot has a fourth state the others cannot have. With no key of its own it does
      // not fail — it inherits the shared text credential, so reporting `missing` beside a working
      // Train would be worse than saying nothing.
      const fallback = provider === 'openai-compatible-train' ? 'inherited' as const : 'missing' as const;
      return {
        provider,
        baseUrl: row?.base_url ?? (provider === 'openai-compatible' ? config.AI_OPENAI_COMPATIBLE_BASE_URL : null),
        keySet: !!row,
        source: row ? 'tenant' as const : platformByProvider[provider] ? 'platform' as const : fallback,
      };
    }),
    apollo: { keySet: !!apolloData?.apollo_key_enc },
    // E8: how many TTS turns in a row the fallback engine has served. Non-zero means the tenant's
    // primary engine is failing while calls still produce audio — the exact fault that went unnoticed
    // for a day because the fallback made it inaudible.
    ttsFallbackRun,
  };
}

// Super-admin toggles whether this tenant may fall back to the shared platform AI
// key. Merges into settings.features rather than replacing settings wholesale.
export async function setPlatformKeySharing(tenantId: string, enabled: boolean) {
  let current;
  try {
    current = await getDb()
      .selectFrom('tenants')
      .select('settings')
      .where('id', '=', tenantId)
      .executeTakeFirstOrThrow();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  const settings = (current?.settings as Record<string, unknown> | null) ?? {};
  const features = { ...(settings.features as Record<string, boolean> | undefined), usePlatformAiKey: enabled };
  const nextSettings = { ...settings, features };

  let tenant;
  try {
    tenant = await getDb()
      .updateTable('tenants')
      .set({ settings: nextSettings as TenantSettings })
      .where('id', '=', tenantId)
      .returningAll()
      .executeTakeFirstOrThrow();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }
  return mapTenant(tenant);
}

export async function listAllUsers() {
  const [publicUsers, orphanRows] = await Promise.all([
    getDb()
      .selectFrom('users')
      .leftJoin('tenants', 'tenants.id', 'users.tenant_id')
      .selectAll('users')
      .select([
        'tenants.name as tenant_name',
        'tenants.slug as tenant_slug',
        'tenants.plan as tenant_plan',
      ])
      .orderBy('users.created_at', 'desc')
      .execute()
      .catch((error: unknown) => {
        throw createAppError('DB_ERROR', (error as Error).message, 500);
      }),
    // The orphan half is now a left-join instead of a paged auth-provider listing,
    // so it can no longer silently truncate at 1000 accounts.
    listOrphanedAuthUsers().catch((error: unknown) => {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }),
  ]);

  const linked = publicUsers.map((user) => ({
    ...mapUser(user),
    tenantName: user.tenant_name,
    tenantSlug: user.tenant_slug,
    tenantPlan: user.tenant_plan,
    isOrphaned: false,
    // Had an account but their tenant was deleted (tenant_id set to null).
    isUnassigned: user.tenant_id === null,
  }));

  // Auth users that have no public.users row (orphaned / invited but never completed)
  const orphaned = orphanRows.map((row) => ({
    id: row.id,
    tenantId: null,
    email: row.email,
    fullName: row.name ?? null,
    role: 'user',
    isActive: false,
    // auth_user has no last-sign-in column; the app tracks that on public.users,
    // which by definition does not exist for an orphan.
    lastSeenAt: null,
    createdAt: row.createdAt.toISOString(),
    tenantName: null,
    tenantSlug: null,
    tenantPlan: null,
    isOrphaned: true,
    isUnassigned: false,
  }));

  return [...linked, ...orphaned];
}

// Assign a user to a tenant. Handles two cases: an auth-only orphan (no
// public.users row yet → insert) and an "unassigned" user whose tenant was
// deleted (row exists with tenant_id null → re-point it). A user who already
// belongs to an active tenant is rejected.
export async function assignOrphanedUser(
  userId: string,
  tenantId: string,
  role: string,
  fullName?: string,
) {
  let existing;
  try {
    existing = await getDb()
      .selectFrom('users')
      .select(['id', 'tenant_id'])
      .where('id', '=', userId)
      .executeTakeFirst() ?? null;
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  if (existing) {
    if (existing.tenant_id) {
      throw createAppError('CONFLICT', 'User already assigned to a tenant', 409);
    }
    const update: Updateable<UserTable> = {
      tenant_id: tenantId,
      role: role as UserRole,
      is_active: true,
    };
    if (fullName) update.full_name = fullName;
    let user;
    try {
      user = await getDb()
        .updateTable('users')
        .set(update)
        .where('id', '=', userId)
        .returningAll()
        .executeTakeFirstOrThrow();
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
    return mapUser(user);
  }

  // No public.users row — adopt the orphaned auth user.
  const authUser = await getAuthUser(userId);
  if (!authUser) throw createAppError('NOT_FOUND', 'Auth user not found', 404);

  const email = authUser.email;
  const name = fullName ?? authUser.name ?? email;

  let user;
  try {
    user = await getDb()
      .insertInto('users')
      .values({ id: userId, tenant_id: tenantId, email, full_name: name, role: role as UserRole })
      .returningAll()
      .executeTakeFirstOrThrow();
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      throw createAppError('CONFLICT', 'User already assigned to a tenant', 409);
    }
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }
  return mapUser(user);
}

// Remove a user from a tenant without deleting their account: null the
// tenant_id so they become "unassigned" (the inverse of assignOrphanedUser).
// Scoped by both id and old tenant so a stale/mismatched tenant can never null
// the wrong row. is_active is left untouched, mirroring deleteTenant.
export async function removeUserFromTenant(tenantId: string, userId: string) {
  let user;
  try {
    user = await getDb()
      .updateTable('users')
      .set({ tenant_id: null })
      .where('id', '=', userId)
      .where('tenant_id', '=', tenantId)
      .returningAll()
      .executeTakeFirst();
  } catch (error) {
    throw createAppError('DB_ERROR', (error as Error).message, 500);
  }

  if (!user) throw createAppError('NOT_FOUND', 'User not found in this tenant', 404);
  return mapUser(user);
}

/**
 * E13: both Compatible slots store their own endpoint — migration `0018` CHECKs `base_url IS NOT NULL`
 * for `openai-compatible` *and* `openai-compatible-train`. Naming only the shared slot here forced the
 * Train row to NULL, so every Train key save died on that CHECK as an opaque 500 ("Internal error" in
 * production) and the admin saw a key that simply would not stick.
 */
export function providerRequiresBaseUrl(provider: AiCredentialProviderId): boolean {
  return provider === 'openai-compatible' || provider === 'openai-compatible-train';
}

export async function setTenantAiKeys(
  tenantId: string,
  keys: {
    providers?: Array<{ provider: AiCredentialProviderId; apiKey?: string | null; baseUrl?: string | null }>;
    apolloKey?: string | null;
  },
) {
  for (const providerInput of keys.providers ?? []) {
    if (providerInput.apiKey === undefined) continue;
    if (providerInput.apiKey === null) {
      try {
        await getDb()
          .deleteFrom('tenant_ai_provider_credentials')
          .where('tenant_id', '=', tenantId)
          .where('provider', '=', providerInput.provider)
          .execute();
      } catch (error) {
        throw createAppError('DB_ERROR', (error as Error).message, 500);
      }
      continue;
    }
    let baseUrl: string | null = null;
    if (providerRequiresBaseUrl(providerInput.provider)) {
      // A key with no endpoint cannot be stored at all, so say that instead of letting the blank fall
      // through to the URL validator and surface as a 500. Going back to inheriting is Clear (null),
      // which deletes the row — not a blank endpoint left beside a key.
      if (!providerInput.baseUrl) {
        throw createAppError('AI_ENDPOINT_REQUIRED', `${providerInput.provider} needs an endpoint alongside the API key.`, 400);
      }
      baseUrl = await validateProviderBaseUrl(providerInput.baseUrl);
    }
    const encryptedApiKey = encrypt(providerInput.apiKey);
    const updatedAt = new Date();
    try {
      await getDb()
        .insertInto('tenant_ai_provider_credentials')
        .values({
          tenant_id: tenantId,
          provider: providerInput.provider,
          api_key_enc: encryptedApiKey,
          base_url: baseUrl,
          updated_at: updatedAt,
        })
        .onConflict((oc) => oc
          .columns(['tenant_id', 'provider'])
          .doUpdateSet({
            api_key_enc: encryptedApiKey,
            base_url: baseUrl,
            updated_at: updatedAt,
          }))
        .execute();
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
  }

  if (keys.apolloKey !== undefined) {
    const encryptedApolloKey = keys.apolloKey ? encrypt(keys.apolloKey) : null;
    const updatedAt = new Date();
    try {
      await getDb()
        .insertInto('tenant_ai_keys')
        .values({
          tenant_id: tenantId,
          apollo_key_enc: encryptedApolloKey,
          updated_at: updatedAt,
        })
        .onConflict((oc) => oc
          .column('tenant_id')
          .doUpdateSet({
            apollo_key_enc: encryptedApolloKey,
            updated_at: updatedAt,
          }))
        .execute();
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
  }
}
