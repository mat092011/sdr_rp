import { betterAuth } from 'better-auth';
import { emailOTP, magicLink } from 'better-auth/plugins';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { getDb, getPool } from './db.js';
import {
  sendDemoOtpEmail,
  sendInviteEmail,
  sendMagicLinkEmail,
  sendResetPasswordEmail,
} from '../services/email.service.js';

/** Exported so auth-users.service.ts hashes invite passwords at the same cost. */
export const BCRYPT_ROUNDS = 10;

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

/**
 * The OTP goes out *before* the account exists, so `users.language` is empty for
 * exactly the people this email is for. The demo signup recorded the language of
 * the page they filled in; fall back to that, then to English.
 */
async function otpLanguageFor(email: string): Promise<string | null> {
  const fromUser = await languageFor(email);
  if (fromUser) return fromUser;

  const row = await getDb()
    .selectFrom('demo_signups')
    .select('locale')
    .where('email', '=', email.toLowerCase())
    .executeTakeFirst()
    .catch(() => undefined);
  return row?.locale ?? null;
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
    // No public self-registration with a chosen password. Accounts are created by a
    // super-admin (createInvitedUser) or by OTP sign-in from the demo funnel; leaving
    // /api/auth/sign-up/email open would let anyone pre-create an auth_user for someone
    // else's work email with a password they know, and keep that password after the real
    // person signs in by OTP. createInvitedUser writes auth_user/auth_account directly
    // because this flag blocks the server-side signUpEmail call as well.
    disableSignUp: true,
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
    // The demo funnel's only credential. Sign-up is left enabled here — unlike
    // emailAndPassword above — because signing in with a code is how a first-time
    // visitor's auth_user comes into existence. That is safe: an auth_user with no
    // public.users row is inert (auth.plugin.ts 401s on it), and POST /demo/activate,
    // which is the only thing that grants a tenant seat, additionally requires a
    // demo_signups row. So the form, and the consent it records, cannot be bypassed
    // by calling /api/auth/email-otp/* directly.
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 3,
      // A database dump must not hand out live codes.
      storeOTP: 'hashed',
      resendStrategy: 'rotate',
      rateLimit: { window: 60, max: 3 },
      sendVerificationOTP: async ({ email, otp, type }) => {
        // Only the demo sign-in flow is wired up; the plugin's other types
        // (email-verification, forget-password, change-email) are unreachable and
        // must not silently send a demo-worded email if one is ever enabled.
        if (type !== 'sign-in') return;
        await sendDemoOtpEmail(email, otp, await otpLanguageFor(email));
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
