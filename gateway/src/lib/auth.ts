import { betterAuth } from 'better-auth';
import { magicLink } from 'better-auth/plugins';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { getDb, getPool } from './db.js';
import {
  sendInviteEmail,
  sendMagicLinkEmail,
  sendResetPasswordEmail,
} from '../services/email.service.js';

const BCRYPT_ROUNDS = 10;

/**
 * bcrypt for both hashing and verification.
 *
 * Supabase GoTrue stored bcrypt hashes, so the rows imported from auth.users
 * verify directly — no dual-path verify, no rehash-on-login, and no chance of
 * locking anyone out during the cutover.
 */
async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

async function verifyPassword(data: { password: string; hash: string }): Promise<boolean> {
  return bcrypt.compare(data.password, data.hash);
}

/** Emails follow the recipient's saved UI language; unknown users fall back to English. */
async function languageFor(email: string): Promise<string | null> {
  const row = await getDb()
    .selectFrom('users')
    .select('language')
    .where('email', '=', email)
    .executeTakeFirst()
    .catch(() => undefined);
  return row?.language ?? null;
}

export const auth = betterAuth({
  // Reuse the app's pool — one set of connections serves auth and queries.
  database: getPool(),
  basePath: '/api/auth',
  secret: config.BETTER_AUTH_SECRET,
  baseURL: config.BETTER_AUTH_URL,
  trustedOrigins: [config.CORS_ORIGIN, config.FRONTEND_URL],

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    password: { hash: hashPassword, verify: verifyPassword },
    sendResetPassword: async ({ user, url }) => {
      const language = await languageFor(user.email);
      // Invites reuse this same token flow; the /accept-invite redirect baked into
      // the callback URL is what tells the two apart, with no extra server state.
      if (url.includes('accept-invite')) {
        await sendInviteEmail(user.email, url, language);
        return;
      }
      await sendResetPasswordEmail(user.email, url, language);
    },
  },

  plugins: [
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        await sendMagicLinkEmail(email, url, await languageFor(email));
      },
    }),
  ],

  // public.users already exists as the app's tenant-membership table; a singular
  // `user` table beside it would be a permanent foot-gun.
  user: { modelName: 'auth_user' },
  session: {
    modelName: 'auth_session',
    // Validate from the signed cookie instead of hitting the DB on every request.
    cookieCache: { enabled: true, maxAge: 300 },
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  account: { modelName: 'auth_account' },
  verification: { modelName: 'auth_verification' },

  advanced: {
    // UUIDs so ids drop straight into public.users.id (uuid) and every tenant FK.
    database: { generateId: 'uuid' },
    cookiePrefix: config.AUTH_COOKIE_PREFIX,
    ...(config.AUTH_COOKIE_DOMAIN
      ? { crossSubDomainCookies: { enabled: true, domain: config.AUTH_COOKIE_DOMAIN } }
      : {}),
  },
});

export type Auth = typeof auth;
