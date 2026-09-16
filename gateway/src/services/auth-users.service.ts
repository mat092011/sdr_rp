import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { auth, BCRYPT_ROUNDS } from '../lib/auth.js';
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
 *
 * Written as a direct insert rather than `auth.api.signUpEmail`, because
 * `emailAndPassword.disableSignUp` is now on: public self-registration with a
 * chosen password is an account-takeover vector once OTP sign-in exists (an
 * attacker pre-creates the victim's work email with a password they know, the
 * victim later signs in by OTP into that same account, and the password keeps
 * working). Turning the flag on closes the public route and also blocks the
 * server-side call, so the two rows Better Auth would have written are written
 * here instead — same shape, same bcrypt cost, same `providerId: 'credential'`,
 * so `requestPasswordReset` and `signInEmail` treat the row identically.
 */
export async function createInvitedUser(email: string, fullName: string): Promise<string> {
  const temporaryPassword = `${randomBytes(24).toString('base64url')}Aa1!`;
  const id = randomUUID();
  const now = new Date();

  try {
    await getDb()
      .transaction()
      .execute(async (trx) => {
        await trx
          .insertInto('auth_user')
          .values({ id, email, name: fullName, emailVerified: false, updatedAt: now })
          .execute();

        await trx
          .insertInto('auth_account')
          .values({
            // Better Auth stores the user id as the credential account's accountId.
            accountId: id,
            providerId: 'credential',
            userId: id,
            password: await bcrypt.hash(temporaryPassword, BCRYPT_ROUNDS),
            updatedAt: now,
          })
          .execute();
      });

    return id;
  } catch (error) {
    // 23505 on auth_user's unique email index — the check signUpEmail used to make.
    if ((error as { code?: string }).code === '23505') {
      throw createAppError('CONFLICT', 'A user with this email already exists', 409);
    }
    throw createAppError('AUTH_ERROR', (error as Error).message ?? 'Failed to create account', 500);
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

/**
 * Keep `auth_user.name` in step with `public.users.full_name`.
 *
 * Two tables hold the same fact and only one of them was ever written. `full_name` is what the
 * profile page and every admin table read; `auth_user.name` is what rides in the session cookie,
 * which is where the sidebar's account row and the dashboard greeting get their name from
 * (`AuthProvider` → `data.user.name`). Editing your own name therefore changed the profile screen
 * and nothing else — the header kept greeting you as whoever the admin typed at invite time.
 *
 * Phase 6 made that impossible to leave: the accept-invite page collects the invitee's own name,
 * so without this the first screen a new user sees greets them by the wrong one.
 *
 * `updatedAt` is written explicitly because Better Auth owns the column and Postgres has no
 * trigger on it — the schema declares it NOT NULL with no default on update.
 */
export async function setAuthUserName(id: string, name: string): Promise<void> {
  await getDb()
    .updateTable('auth_user')
    .set({ name, updatedAt: new Date() })
    .where('id', '=', id)
    .execute()
    // The profile update itself has already succeeded by the time this runs; a failure here is a
    // stale header, not a lost edit, and must not turn a saved profile into an error.
    .catch(() => undefined);
}
