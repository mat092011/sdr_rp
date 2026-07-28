import { supabaseAdmin } from '../lib/supabase.js';
import { encrypt } from './encryption.js';
import { createAppError } from '../types/index.js';
import { PLATFORM_TENANT_ID } from '../lib/constants.js';
import { config } from '../config.js';
import { validateProviderBaseUrl } from './ai/endpoint-security.js';
import { platformKeyAvailable } from './ai/credentials.js';
import type { AiProviderId } from './ai/contracts.js';

function mapTenant(t: Record<string, unknown>) {
  return {
    id: t.id,
    name: t.name,
    slug: t.slug,
    plan: t.plan,
    isActive: t.is_active,
    demoExpiresAt: t.demo_expires_at,
    maxUsers: t.max_users,
    settings: t.settings,
    about: t.about ?? null,
    createdAt: t.created_at,
    users: t.users,
  };
}

function mapUser(u: Record<string, unknown>) {
  return {
    id: u.id,
    tenantId: u.tenant_id,
    email: u.email,
    fullName: u.full_name,
    role: u.role,
    isActive: u.is_active,
    lastSeenAt: u.last_seen_at,
    createdAt: u.created_at,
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
  const { data: tenant, error: tenantError } = await supabaseAdmin
    .from('tenants')
    .insert({ name, slug, plan, max_users: maxUsers, demo_expires_at: demoExpiresAt })
    .select()
    .single();

  if (tenantError) {
    if (tenantError.code === '23505') {
      throw createAppError('SLUG_TAKEN', `Tenant slug '${slug}' is already taken`, 409);
    }
    throw createAppError('DB_ERROR', tenantError.message, 500);
  }

  // Create Supabase auth user (sends magic link invite)
  const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.inviteUserByEmail(
    ownerEmail,
    { data: { full_name: ownerName }, redirectTo: `${config.FRONTEND_URL}/accept-invite` },
  );

  if (authError) {
    // Rollback tenant creation
    await supabaseAdmin.from('tenants').delete().eq('id', tenant.id);
    throw createAppError('AUTH_ERROR', authError.message, 500);
  }

  // Create user row linked to tenant
  const { error: userError } = await supabaseAdmin.from('users').insert({
    id: authUser.user.id,
    tenant_id: tenant.id,
    email: ownerEmail,
    full_name: ownerName,
    role: 'owner',
  });

  if (userError) {
    // Roll back both prior steps so a failed users insert leaves no orphaned
    // tenant row and no orphaned auth user.
    await supabaseAdmin.from('tenants').delete().eq('id', tenant.id);
    await supabaseAdmin.auth.admin.deleteUser(authUser.user.id);
    throw createAppError('DB_ERROR', userError.message, 500);
  }

  return mapTenant(tenant as Record<string, unknown>);
}

export async function listTenants() {
  const { data, error } = await supabaseAdmin
    .from('tenants')
    .select('*, users(count)')
    .order('created_at', { ascending: false });

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  return (data as Record<string, unknown>[]).map(mapTenant);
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
  const dbUpdates: Record<string, unknown> = {};
  if (updates.name !== undefined) dbUpdates.name = updates.name;
  if (updates.slug !== undefined) dbUpdates.slug = updates.slug;
  if (updates.plan !== undefined) dbUpdates.plan = updates.plan;
  if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
  if (updates.demoExpiresAt !== undefined) dbUpdates.demo_expires_at = updates.demoExpiresAt;
  if (updates.maxUsers !== undefined) dbUpdates.max_users = updates.maxUsers;
  if (updates.settings !== undefined) dbUpdates.settings = updates.settings;
  if (updates.about !== undefined) dbUpdates.about = updates.about;

  const { data, error } = await supabaseAdmin
    .from('tenants')
    .update(dbUpdates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  return mapTenant(data as Record<string, unknown>);
}

// Hard-delete a tenant. The FK on users.tenant_id is ON DELETE SET NULL, so its
// members survive as "unassigned"; every other tenant-scoped table cascades
// away. Returns the ids of the users left unassigned so callers can bust their
// auth caches. The platform tenant can never be deleted.
export async function deleteTenant(id: string): Promise<string[]> {
  if (id === PLATFORM_TENANT_ID) {
    throw createAppError('FORBIDDEN', 'The platform tenant cannot be deleted', 403);
  }

  const { data: members, error: membersError } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('tenant_id', id);
  if (membersError) throw createAppError('DB_ERROR', membersError.message, 500);

  const { error } = await supabaseAdmin.from('tenants').delete().eq('id', id);
  if (error) throw createAppError('DB_ERROR', error.message, 500);

  return (members as { id: string }[]).map((m) => m.id);
}

export async function listTenantUsers(tenantId: string) {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  return (data as Record<string, unknown>[]).map(mapUser);
}

export async function inviteUser(tenantId: string, email: string, fullName: string, role: string) {
  const { data: tenantRow, error: tenantErr } = await supabaseAdmin
    .from('tenants')
    .select('max_users')
    .eq('id', tenantId)
    .single();
  if (tenantErr) throw createAppError('DB_ERROR', tenantErr.message, 500);

  const { count: seatCount, error: countErr } = await supabaseAdmin
    .from('users')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .not('is_active', 'is', false);
  if (countErr) throw createAppError('DB_ERROR', countErr.message, 500);

  const maxUsers = (tenantRow as { max_users: number }).max_users;
  if (seatCount !== null && seatCount >= maxUsers) {
    throw createAppError(
      'MAX_USERS_REACHED',
      `Seat limit reached (${seatCount}/${maxUsers}). Deactivate a user or upgrade the plan.`,
      403,
    );
  }

  const { data: authUser, error: authError } =
    await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${config.FRONTEND_URL}/accept-invite`,
    });
  if (authError) throw createAppError('AUTH_ERROR', authError.message, 500);

  const { data, error } = await supabaseAdmin
    .from('users')
    .insert({ id: authUser.user.id, tenant_id: tenantId, email, full_name: fullName, role })
    .select()
    .single();

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  return mapUser(data as Record<string, unknown>);
}

export async function updateUser(
  tenantId: string,
  userId: string,
  updates: { isActive?: boolean; role?: string; fullName?: string; aboutMe?: string | null },
) {
  const dbUpdates: Record<string, unknown> = {};
  if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
  if (updates.role !== undefined) dbUpdates.role = updates.role;
  if (updates.fullName !== undefined) dbUpdates.full_name = updates.fullName;
  if (updates.aboutMe !== undefined) dbUpdates.about_me = updates.aboutMe;

  const { data, error } = await supabaseAdmin
    .from('users')
    .update(dbUpdates)
    .eq('id', userId)
    .eq('tenant_id', tenantId)
    .select()
    .single();

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  return mapUser(data as Record<string, unknown>);
}

export async function getTenantAiKeyStatus(tenantId: string) {
  const [{ data, error }, { data: apolloData, error: apolloError }, { data: tenantData, error: tenantError }] = await Promise.all([
    supabaseAdmin
    .from('tenant_ai_provider_credentials')
    .select('provider, base_url')
    .eq('tenant_id', tenantId)
    .returns<Array<{ provider: AiProviderId; base_url: string | null }>>(),
    supabaseAdmin.from('tenant_ai_keys').select('apollo_key_enc').eq('tenant_id', tenantId).maybeSingle(),
    supabaseAdmin.from('tenants').select('settings').eq('id', tenantId)
      .maybeSingle<{ settings: { features?: Record<string, boolean> } | null }>(),
  ]);

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  if (apolloError) throw createAppError('DB_ERROR', apolloError.message, 500);
  if (tenantError) throw createAppError('DB_ERROR', tenantError.message, 500);
  const rows = data ?? [];
  const byProvider = new Map(rows.map((row) => [row.provider, row]));
  // The platform key is only a real fallback for a tenant the super-admin has opted in,
  // and only when a shared key actually exists (stored on the `platform` tenant, or env).
  const shareEnabled = tenantData?.settings?.features?.usePlatformAiKey === true;
  const [platformOpenAi, platformCompatible, platformCartesia] = shareEnabled
    ? await Promise.all([
        platformKeyAvailable('openai'),
        platformKeyAvailable('openai-compatible'),
        platformKeyAvailable('cartesia'),
      ])
    : [false, false, false];
  const platformByProvider: Record<'openai' | 'openai-compatible' | 'cartesia', boolean> = {
    openai: platformOpenAi,
    'openai-compatible': platformCompatible,
    cartesia: platformCartesia,
  };
  return {
    providers: (['openai', 'openai-compatible', 'cartesia'] as const).map((provider) => {
      const row = byProvider.get(provider);
      return {
        provider,
        baseUrl: row?.base_url ?? (provider === 'openai-compatible' ? config.AI_OPENAI_COMPATIBLE_BASE_URL : null),
        keySet: !!row,
        source: row ? 'tenant' as const : platformByProvider[provider] ? 'platform' as const : 'missing' as const,
      };
    }),
    apollo: { keySet: !!(apolloData as { apollo_key_enc?: string } | null)?.apollo_key_enc },
  };
}

// Super-admin toggles whether this tenant may fall back to the shared platform AI
// key. Merges into settings.features rather than replacing settings wholesale.
export async function setPlatformKeySharing(tenantId: string, enabled: boolean) {
  const { data: current, error: readError } = await supabaseAdmin
    .from('tenants')
    .select('settings')
    .eq('id', tenantId)
    .single();
  if (readError) throw createAppError('DB_ERROR', readError.message, 500);

  const settings = (current?.settings as Record<string, unknown> | null) ?? {};
  const features = { ...(settings.features as Record<string, boolean> | undefined), usePlatformAiKey: enabled };
  const nextSettings = { ...settings, features };

  const { data, error } = await supabaseAdmin
    .from('tenants')
    .update({ settings: nextSettings })
    .eq('id', tenantId)
    .select()
    .single();
  if (error) throw createAppError('DB_ERROR', error.message, 500);
  return mapTenant(data as Record<string, unknown>);
}

export async function listAllUsers() {
  const [{ data: publicUsers, error }, { data: authData, error: authError }] = await Promise.all([
    supabaseAdmin.from('users').select('*, tenants(name, slug, plan)').order('created_at', { ascending: false }),
    supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  if (authError) throw createAppError('AUTH_ERROR', authError.message, 500);

  const linkedIds = new Set((publicUsers as Record<string, unknown>[]).map((u) => u.id as string));

  const linked = (publicUsers as Record<string, unknown>[]).map((u) => ({
    ...mapUser(u),
    tenantName: (u.tenants as { name: string } | null)?.name ?? null,
    tenantSlug: (u.tenants as { slug: string } | null)?.slug ?? null,
    tenantPlan: (u.tenants as { plan: string } | null)?.plan ?? null,
    isOrphaned: false,
    // Had an account but their tenant was deleted (tenant_id set to null).
    isUnassigned: u.tenant_id === null,
  }));

  // Auth users that have no public.users row (orphaned / invited but never completed)
  const orphaned = (authData.users ?? [])
    .filter((au) => !linkedIds.has(au.id))
    .map((au) => ({
      id: au.id,
      tenantId: null,
      email: au.email ?? '',
      fullName: (au.user_metadata?.full_name as string | null) ?? null,
      role: 'user',
      isActive: false,
      lastSeenAt: au.last_sign_in_at ?? null,
      createdAt: au.created_at,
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
  const { data: existing, error: existingErr } = await supabaseAdmin
    .from('users')
    .select('id, tenant_id')
    .eq('id', userId)
    .maybeSingle();
  if (existingErr) throw createAppError('DB_ERROR', existingErr.message, 500);

  if (existing) {
    if ((existing as { tenant_id: string | null }).tenant_id) {
      throw createAppError('CONFLICT', 'User already assigned to a tenant', 409);
    }
    const update: Record<string, unknown> = { tenant_id: tenantId, role, is_active: true };
    if (fullName) update.full_name = fullName;
    const { data, error } = await supabaseAdmin
      .from('users')
      .update(update)
      .eq('id', userId)
      .select()
      .single();
    if (error) throw createAppError('DB_ERROR', error.message, 500);
    return mapUser(data as Record<string, unknown>);
  }

  // No public.users row — adopt the orphaned auth user.
  const { data: authUser, error: authErr } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (authErr || !authUser.user) throw createAppError('NOT_FOUND', 'Auth user not found', 404);

  const email = authUser.user.email ?? '';
  const name = fullName ?? (authUser.user.user_metadata?.full_name as string | null) ?? email;

  const { data, error } = await supabaseAdmin
    .from('users')
    .insert({ id: userId, tenant_id: tenantId, email, full_name: name, role })
    .select()
    .single();

  if (error) {
    if (error.code === '23505') throw createAppError('CONFLICT', 'User already assigned to a tenant', 409);
    throw createAppError('DB_ERROR', error.message, 500);
  }
  return mapUser(data as Record<string, unknown>);
}

// Remove a user from a tenant without deleting their account: null the
// tenant_id so they become "unassigned" (the inverse of assignOrphanedUser).
// Scoped by both id and old tenant so a stale/mismatched tenant can never null
// the wrong row. is_active is left untouched, mirroring deleteTenant.
export async function removeUserFromTenant(tenantId: string, userId: string) {
  const { data, error } = await supabaseAdmin
    .from('users')
    .update({ tenant_id: null })
    .eq('id', userId)
    .eq('tenant_id', tenantId)
    .select()
    .maybeSingle();

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  if (!data) throw createAppError('NOT_FOUND', 'User not found in this tenant', 404);
  return mapUser(data as Record<string, unknown>);
}

export async function setTenantAiKeys(
  tenantId: string,
  keys: {
    providers?: Array<{ provider: AiProviderId; apiKey?: string | null; baseUrl?: string | null }>;
    apolloKey?: string | null;
  },
) {
  for (const providerInput of keys.providers ?? []) {
    if (providerInput.apiKey === undefined) continue;
    if (providerInput.apiKey === null) {
      const { error } = await supabaseAdmin.from('tenant_ai_provider_credentials')
        .delete().eq('tenant_id', tenantId).eq('provider', providerInput.provider);
      if (error) throw createAppError('DB_ERROR', error.message, 500);
      continue;
    }
    const baseUrl = providerInput.provider === 'openai-compatible'
      ? await validateProviderBaseUrl(providerInput.baseUrl ?? '')
      : null;
    const { error } = await supabaseAdmin.from('tenant_ai_provider_credentials').upsert({
      tenant_id: tenantId,
      provider: providerInput.provider,
      api_key_enc: encrypt(providerInput.apiKey),
      base_url: baseUrl,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id,provider' });
    if (error) throw createAppError('DB_ERROR', error.message, 500);
  }

  if (keys.apolloKey !== undefined) {
    const { error } = await supabaseAdmin.from('tenant_ai_keys').upsert({
      tenant_id: tenantId,
      apollo_key_enc: keys.apolloKey ? encrypt(keys.apolloKey) : null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'tenant_id' });
    if (error) throw createAppError('DB_ERROR', error.message, 500);
  }
}
