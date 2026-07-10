import { supabaseAdmin } from '../lib/supabase.js';
import { encrypt } from './encryption.js';
import { createAppError } from '../types/index.js';
import { config } from '../config.js';
import { validateCompatibleBaseUrl } from './ai.service.js';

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
  const { data, error } = await supabaseAdmin
    .from('tenant_ai_keys')
    .select('*')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  if (error) throw createAppError('DB_ERROR', error.message, 500);
  const row = (data as Record<string, unknown> | null) ?? {};
  const tenantChatConfigured = !!row.chat_base_url && !!row.chat_api_key_enc;
  const officialKeySet = !!row.openai_key_enc;
  const platformChatConfigured = !!config.OPENAI_COMPATIBLE_API_KEY ||
    (config.OPENAI_COMPATIBLE_BASE_URL === 'https://api.openai.com/v1' && (!!config.OPENAI_API_KEY || officialKeySet));
  return {
    chat: {
      baseUrl: typeof row.chat_base_url === 'string' ? row.chat_base_url : null,
      keySet: !!row.chat_api_key_enc,
      source: tenantChatConfigured ? 'tenant' : platformChatConfigured ? 'platform' : 'missing',
    },
    openai: {
      keySet: officialKeySet,
      source: officialKeySet ? 'tenant' : config.OPENAI_API_KEY ? 'platform' : 'missing',
    },
    apollo: { keySet: !!row.apollo_key_enc },
  };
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
    }));

  return [...linked, ...orphaned];
}

export async function assignOrphanedUser(
  userId: string,
  tenantId: string,
  role: string,
  fullName?: string,
) {
  // Fetch email from auth.users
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

export async function setTenantAiKeys(
  tenantId: string,
  keys: { chatBaseUrl?: string | null; chatApiKey?: string | null; openaiApiKey?: string | null; apolloKey?: string | null },
) {
  const { data: existing, error: readError } = await supabaseAdmin
    .from('tenant_ai_keys')
    .select('*')
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (readError) throw createAppError('DB_ERROR', readError.message, 500);

  const old = (existing as Record<string, unknown> | null) ?? {};
  const chatBaseUrl = keys.chatBaseUrl === undefined
    ? (typeof old.chat_base_url === 'string' ? old.chat_base_url : null)
    : keys.chatBaseUrl;
  const chatKeySet = keys.chatApiKey === undefined ? !!old.chat_api_key_enc : !!keys.chatApiKey;
  if (!!chatBaseUrl !== chatKeySet) {
    throw createAppError('INVALID_AI_CONFIG', 'Compatible chat endpoint and API key must be configured together.', 400);
  }

  const updates: Record<string, string | null> = {};
  if (keys.chatBaseUrl !== undefined)
    updates.chat_base_url = keys.chatBaseUrl ? await validateCompatibleBaseUrl(keys.chatBaseUrl) : null;
  if (keys.chatApiKey !== undefined)
    updates.chat_api_key_enc = keys.chatApiKey ? encrypt(keys.chatApiKey) : null;
  if (keys.openaiApiKey !== undefined)
    updates.openai_key_enc = keys.openaiApiKey ? encrypt(keys.openaiApiKey) : null;
  if (keys.apolloKey !== undefined)
    updates.apollo_key_enc = keys.apolloKey ? encrypt(keys.apolloKey) : null;

  const { error } = await supabaseAdmin
    .from('tenant_ai_keys')
    .upsert({ tenant_id: tenantId, ...updates, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' });

  if (error) throw createAppError('DB_ERROR', error.message, 500);
}
