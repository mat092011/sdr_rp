import { getDb } from '../lib/db.js';
import { setAuthUserName } from './auth-users.service.js';

/**
 * What the invite screen is allowed to know before anyone signs in.
 *
 * `STITCH_BRIEF.md` X3 asks the accept-invite page to show *which organisation the user is
 * joining*, and to collect their own name. Nothing on that page could do either: the only thing
 * the browser holds is a one-time token in the query string, and the token says nothing about
 * itself.
 *
 * It says nothing on the server either, in isolation — but Better Auth stores it. A reset-password
 * token is a row in `auth_verification` with `identifier = 'reset-password:<token>'` and
 * `value = <auth user id>` (better-auth/dist/api/routes/password.mjs). From that id the tenant, and
 * therefore the workspace name, is one join away.
 *
 * TWO RULES THIS DELIBERATELY STANDS OUTSIDE, both worth stating rather than discovering later:
 *
 * 1. **No tenant predicate.** Every other query in this codebase carries its own `tenant_id`
 *    because there is no RLS. These cannot: they run with no session, and resolving the tenant
 *    *is* the question. The token is the scope. It is single-use, it expires in an hour, and it
 *    was mailed to the address it describes.
 *
 * 2. **Nothing here consumes the token.** `consumeVerificationValue` is what Better Auth calls
 *    when the password is actually set; previewing must not burn the link, or opening the page
 *    would invalidate it and every invitee would need a second email.
 *
 * What comes back is the organisation name, the invited address and the name the admin typed. All
 * three are already in the mailbox that received the link — the email says who invited you and to
 * what — so this discloses nothing to the holder of a valid token that the token did not come
 * wrapped in. Showing the address matters: an invite sent to the wrong mailbox is caught here
 * rather than after the password is set.
 *
 * Invites and password resets are the same token type on the server (see `sendResetPassword` in
 * `lib/auth.ts` — the `/accept-invite` redirect is the only thing that tells them apart), so this
 * resolves either. That is why nothing below is named for invites beyond the entry points.
 */

export type InviteFailure = 'expired' | 'unknown';

export type InvitePreview =
  | { valid: true; organisation: string | null; email: string; name: string | null }
  | { valid: false; reason: InviteFailure };

/** Better Auth's key format for a password-reset verification row. */
export function verificationIdentifier(token: string): string {
  return `reset-password:${token}`;
}

/**
 * Why a row does not yield a preview — kept separate from the query so it is testable, since it is
 * the half with the decisions in it.
 *
 * A missing row and an expired one are different facts and the page says different things about
 * them: an expired link is worth asking for a fresh invite, a link that was never valid (or was
 * already used — Better Auth deletes the row on consumption, so the two are indistinguishable
 * here) means something is wrong with the link itself. Better Auth's own callback collapses both
 * into `INVALID_TOKEN`.
 */
export function previewFailure(
  row: { expiresAt: Date } | undefined,
  now: Date,
): InviteFailure | null {
  if (!row) return 'unknown';
  if (row.expiresAt.getTime() <= now.getTime()) return 'expired';
  return null;
}

/** Resolve a token to its auth user id, or the reason it does not resolve. Never consumes it. */
async function resolveToken(
  token: string,
  now: Date,
): Promise<{ userId: string } | { reason: InviteFailure }> {
  const row = await getDb()
    .selectFrom('auth_verification')
    .select(['value', 'expiresAt'])
    .where('identifier', '=', verificationIdentifier(token))
    .executeTakeFirst()
    .catch(() => undefined);

  const failure = previewFailure(row, now);
  return failure ? { reason: failure } : { userId: row!.value };
}

export async function previewInvite(token: string, now = new Date()): Promise<InvitePreview> {
  const resolved = await resolveToken(token, now);
  if ('reason' in resolved) return { valid: false, reason: resolved.reason };

  const user = await getDb()
    .selectFrom('users')
    .leftJoin('tenants', 'tenants.id', 'users.tenant_id')
    .select(['users.email as email', 'users.full_name as fullName', 'tenants.name as organisation'])
    .where('users.id', '=', resolved.userId)
    .executeTakeFirst()
    .catch(() => undefined);

  // The verification row outlives its user only if the account was deleted mid-invite. Treating
  // that as "unknown" is the truthful answer: there is no longer anything to join.
  if (!user) return { valid: false, reason: 'unknown' };

  return {
    valid: true,
    organisation: user.organisation,
    email: user.email,
    name: user.fullName,
  };
}

/**
 * Write the name the invitee typed for themselves.
 *
 * Both tables, for the reason `setAuthUserName` documents: `public.users.full_name` is what the
 * product reads, `auth_user.name` is what the session cookie carries, and writing only one is how
 * a header ends up greeting somebody by a name they never chose.
 *
 * Returns false for a token that is missing or expired, so the route can answer 400 rather than
 * silently doing nothing.
 */
export async function setInviteName(
  token: string,
  fullName: string,
  now = new Date(),
): Promise<boolean> {
  const resolved = await resolveToken(token, now);
  if ('reason' in resolved) return false;

  await getDb()
    .updateTable('users')
    .set({ full_name: fullName })
    .where('id', '=', resolved.userId)
    .execute();
  await setAuthUserName(resolved.userId, fullName);
  return true;
}
