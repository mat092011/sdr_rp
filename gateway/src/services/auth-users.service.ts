import { randomBytes, randomUUID } from 'node:crypto';
import { auth } from '../lib/auth.js';
import { getDb } from '../lib/db.js';
import { config } from '../config.js';
import { createAppError } from '../types/index.js';

// Identity-side operations that used to go through supabaseAdmin.auth.admin.*.
// Better Auth owns the auth_user / auth_account tables; everything here either
// calls its server API or reads those tables directly.

export interface AuthUserRow {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
  createdAt: Date;
}

/**
 * Create an account for an invited user.
 *
 * The password is random and never shared — the invitee sets their own via the
 * invite link. Creating the row up front matches the previous Supabase behaviour,
 * where the auth user existed before acceptance (that is what listAllUsers'
 * `isOrphaned` flag keys off).
 */
export async function createInvitedUser(email: string, fullName: string): Promise<string> {
  const temporaryPassword = `${randomBytes(24).toString('base64url')}Aa1!`;

  try {
    const result = await auth.api.signUpEmail({
      body: { email, password: temporaryPassword, name: fullName },
    });
    const id = result?.user?.id;
    if (!id) throw new Error('Better Auth did not return a user id');
    return id;
  } catch (error) {
    const message = (error as Error).message ?? 'Failed to create account';
    if (/exists/i.test(message)) {
      throw createAppError('CONFLICT', 'A user with this email already exists', 409);
    }
    throw createAppError('AUTH_ERROR', message, 500);
  }
}

/**
 * Send the "set your password" link. Reuses Better Auth's reset-password token
 * machinery; the /accept-invite redirect is what makes the email use the invite
 * wording (see sendResetPassword in lib/auth.ts).
 */
export async function sendInviteLink(email: string): Promise<void> {
  await auth.api.requestPasswordReset({
    body: { email, redirectTo: `${config.FRONTEND_URL}/accept-invite` },
  });
}

export async function getAuthUser(id: string): Promise<AuthUserRow | null> {
  const row = await getDb()
    .selectFrom('auth_user')
    .select(['id', 'email', 'name', 'emailVerified', 'createdAt'])
    .where('id', '=', id)
    .executeTakeFirst()
    .catch(() => undefined);

  return row ?? null;
}

/** Auth accounts with no public.users row — invited but never completed, or orphaned. */
export async function listOrphanedAuthUsers(): Promise<AuthUserRow[]> {
  return getDb()
    .selectFrom('auth_user')
    .leftJoin('users', 'users.id', 'auth_user.id')
    .select([
      'auth_user.id as id',
      'auth_user.email as email',
      'auth_user.name as name',
      'auth_user.emailVerified as emailVerified',
      'auth_user.createdAt as createdAt',
    ])
    .where('users.id', 'is', null)
    .orderBy('auth_user.createdAt', 'desc')
    .execute();
}

/**
 * Delete the identity. auth_session / auth_account cascade, and so does
 * public.users via the users_id_auth_user_fk constraint.
 */
export async function deleteAuthUser(id: string): Promise<void> {
  await getDb().deleteFrom('auth_user').where('id', '=', id).execute();
}

/** Used when adopting an orphaned auth user into a tenant. */
export function newUserId(): string {
  return randomUUID();
}
