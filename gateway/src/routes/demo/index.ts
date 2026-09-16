/**
 * The self-serve demo funnel.
 *
 * Two public routes drive it — `/demo/signup` records the registration and asks
 * Better Auth to send a code, `/demo/activate` turns a verified session into a
 * seat on the shared demo tenant — and everything else here is the super-admin's
 * view of the result.
 *
 * The public pair is exempted in auth.plugin.ts by method *and* exact path, so
 * `GET /demo/signups` on the neighbouring URL stays behind the role guard.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { auth } from '../../lib/auth.js';
import { getDb } from '../../lib/db.js';
import { logger } from '../../lib/logger.js';
import { requireRole } from '../../plugins/guards.js';
import { ROLES } from '../../lib/roles.js';
import { createAppError } from '../../types/index.js';
import type { DemoUserQuota } from '../../types/index.js';
import {
  isSelfServeDemo,
  resolveUserQuota,
  USER_QUOTA_EVENT_TYPES,
} from '../../plugins/demo.plugin.js';
import {
  demoSeatsUsed,
  demoTenantId,
  findDemoSignupByEmail,
  getUserQuotaOverride,
  markDemoSignup,
  upsertDemoSignup,
  upsertUserQuota,
} from '../../services/demo.service.js';
import { countUserEventsLifetime } from '../../services/usage.service.js';
import { createLeadApplication } from '../../services/lead-applications.service.js';
import { sendLeadApplicationEmail } from '../../services/email.service.js';

/**
 * Bumped whenever the consent copy on /demo changes, so a stored consent can be
 * traced to the words it was given for. The page renders the matching text from
 * the `demo` i18n namespace.
 */
const CONSENT_VERSION = '2026-09-16';

// Mirrors the CHECK constraints in db/migrations/0024_demo_funnel.sql.
const demoSignupSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().toLowerCase().email().max(320),
  jobRole: z.enum(['sdr', 'ae', 'sales_manager', 'head_of_sales', 'founder', 'other']),
  company: z.string().trim().min(1).max(200),
  country: z.string().trim().toUpperCase().length(2),
  // A literal, not a boolean: refusing consent is a schema error rather than a
  // business rule someone can forget to check.
  consent: z.literal(true),
  locale: z.enum(['en', 'de', 'ru', 'uk']).optional(),
  referrer: z.string().trim().max(500).optional(),
  utmSource: z.string().trim().max(200).optional(),
  utmMedium: z.string().trim().max(200).optional(),
  utmCampaign: z.string().trim().max(200).optional(),
  utmTerm: z.string().trim().max(200).optional(),
  utmContent: z.string().trim().max(200).optional(),
  landingPath: z.string().trim().max(500).optional(),
});

const contactSalesSchema = z.object({
  teamSize: z.enum(['1-10', '11-50', '51-200', '200+']),
  message: z.string().trim().min(10).max(2000),
  phone: z.string().trim().max(40).optional(),
  locale: z.enum(['en', 'de', 'ru', 'uk']).optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const statusSchema = z.object({
  status: z.enum(['pending', 'activated', 'existing_user', 'exhausted', 'converted', 'blocked']),
});

// `null` clears an override back to the tenant default; omitting a key leaves it alone.
const grantSchema = z.object({
  calls: z.number().int().min(0).nullable().optional(),
  emails: z.number().int().min(0).nullable().optional(),
  researches: z.number().int().min(0).nullable().optional(),
  tokens: z.number().int().min(0).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export async function demoRoutes(fastify: FastifyInstance) {
  /**
   * Record the registration and send the code.
   *
   * Public and per-IP rate limited. The OTP is requested here, server-side, rather
   * than by the browser calling `/api/auth/email-otp/send-verification-otp`
   * directly: that keeps the form — and the consent record it writes — on the only
   * path that can produce a demo code.
   */
  fastify.post(
    '/demo/signup',
    { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const body = demoSignupSchema.parse(request.body);

      const signup = await upsertDemoSignup({
        email: body.email,
        fullName: body.fullName,
        jobRole: body.jobRole,
        company: body.company,
        country: body.country,
        consentVersion: CONSENT_VERSION,
        locale: body.locale ?? null,
        referrer: body.referrer ?? null,
        utmSource: body.utmSource ?? null,
        utmMedium: body.utmMedium ?? null,
        utmCampaign: body.utmCampaign ?? null,
        utmTerm: body.utmTerm ?? null,
        utmContent: body.utmContent ?? null,
        landingPath: body.landingPath ?? null,
        sourceIp: request.ip ?? null,
      });

      // Someone with an account elsewhere is recorded, but NOT told so here:
      // answering "you already have an account" on a public unauthenticated route
      // is an email-enumeration oracle. The disclosure happens in /demo/activate,
      // which requires possession of the code.
      const existing = await getDb()
        .selectFrom('users')
        .select('tenant_id')
        .where('email', '=', body.email)
        .executeTakeFirst();

      if (existing && existing.tenant_id !== (await demoTenantId())) {
        await markDemoSignup(signup.id, { status: 'existing_user' });
      }

      try {
        await auth.api.sendVerificationOTP({ body: { email: body.email, type: 'sign-in' } });
      } catch (error) {
        // The row is already stored — a lead is never lost to a mail failure. But
        // unlike the marketing form, the code *is* the flow, so this one surfaces.
        logger.error(
          { signupId: signup.id, error: (error as Error).message },
          'demo signup stored but OTP send failed',
        );
        throw createAppError('OTP_SEND_FAILED', 'Could not send your code. Please try again.', 502);
      }

      return reply.status(201).send({ ok: true });
    },
  );

  /**
   * Turn a freshly verified session into a demo seat.
   *
   * Reached immediately after Better Auth's `/sign-in/email-otp` set the cookie,
   * at which point `auth_user` exists but `public.users` does not — which is
   * exactly the state authPlugin 401s on, hence the exemption and the local
   * session resolution.
   *
   * The email is taken from the session and never from the body: the caller may
   * not claim someone else's identity.
   */
  fastify.post('/demo/activate', async (request, reply) => {
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
      else headers.append(key, value);
    }

    const session = await auth.api.getSession({ headers }).catch(() => null);
    if (!session?.user?.id) {
      throw createAppError('UNAUTHORIZED', 'Verify your code first', 401);
    }

    const authUserId = session.user.id;
    const email = session.user.email.toLowerCase();
    const tenantId = await demoTenantId();

    const existing = await getDb()
      .selectFrom('users')
      .select(['id', 'tenant_id'])
      .where('id', '=', authUserId)
      .executeTakeFirst();

    // A real customer who typed their work email into the demo page. Sign them in
    // to their own workspace and touch nothing — no seat, no quota, no tenant move.
    if (existing && existing.tenant_id !== tenantId) {
      const signup = await findDemoSignupByEmail(email);
      if (signup) await markDemoSignup(signup.id, { status: 'existing_user' });
      return reply.send({ demo: false, redirect: '/dashboard' });
    }

    if (!existing) {
      // The form is the only way in. Without this, anyone could skip it — and the
      // consent record it writes — by calling /api/auth/email-otp/* directly.
      const signup = await findDemoSignupByEmail(email);
      if (!signup) {
        throw createAppError('DEMO_SIGNUP_REQUIRED', 'Please start from the demo page', 403);
      }

      const seats = await demoSeatsUsed(tenantId);
      const tenant = await getDb()
        .selectFrom('tenants')
        .select('max_users')
        .where('id', '=', tenantId)
        .executeTakeFirstOrThrow();

      if (seats >= tenant.max_users) {
        throw createAppError(
          'DEMO_CAPACITY',
          'The demo is at capacity right now. Please contact sales.',
          503,
        );
      }

      await getDb()
        .insertInto('users')
        .values({
          id: authUserId,
          tenant_id: tenantId,
          email,
          full_name: signup.full_name,
          role: ROLES.USER,
          language: signup.locale ?? 'en',
          company_name: signup.company,
        })
        // Idempotent against a double-tap on the verify button.
        .onConflict((oc) => oc.column('id').doNothing())
        .execute();

      await markDemoSignup(signup.id, {
        status: 'activated',
        userId: authUserId,
        verified: true,
      });
    }

    const [override, tenantSettings] = await Promise.all([
      getUserQuotaOverride(authUserId),
      getDb()
        .selectFrom('tenants')
        .select('settings')
        .where('id', '=', tenantId)
        .executeTakeFirstOrThrow(),
    ]);

    const quota = resolveUserQuota(override, tenantSettings.settings.demoUserQuota);
    return reply.send({ demo: true, redirect: '/train', quota });
  });

  /**
   * What this demo user has left.
   *
   * Exists so the in-app usage pills tell the truth. They read /usage/summary,
   * which is per tenant and per day — on the shared demo tenant that is a number
   * about everybody, against a ceiling (100 000) that was raised precisely so it
   * would never bind. Without this the pill would read "0 of 100000" while the
   * real cap was three.
   *
   * Returns null limits for any other tenant, so a caller can keep its existing
   * behaviour by checking one field.
   */
  fastify.get('/demo/quota', async (request, reply) => {
    if (!isSelfServeDemo(request.tenant)) {
      return reply.send({ selfServeDemo: false });
    }

    const userId = request.user.id;
    const tenantId = request.tenant.id;

    const [override, calls, emails, researches] = await Promise.all([
      getUserQuotaOverride(userId),
      countUserEventsLifetime(tenantId, userId, USER_QUOTA_EVENT_TYPES.calls),
      countUserEventsLifetime(tenantId, userId, USER_QUOTA_EVENT_TYPES.emails),
      countUserEventsLifetime(tenantId, userId, USER_QUOTA_EVENT_TYPES.researches),
    ]);

    const granted = resolveUserQuota(override, request.tenant.settings.demoUserQuota);
    return reply.send({
      selfServeDemo: true,
      used: { calls, emails, researches },
      granted,
    });
  });

  /**
   * Contact sales from inside the app, after the quota ran out.
   *
   * Not the public POST /lead-applications: that route is exempted from authPlugin
   * by method, so `request.user` is undefined there even with a valid cookie, and
   * it could not resolve which demo account this came from.
   */
  fastify.post(
    '/demo/contact-sales',
    { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } },
    async (request, reply) => {
      if (!isSelfServeDemo(request.tenant)) {
        throw createAppError('NOT_FOUND', 'Not available', 404);
      }

      const body = contactSalesSchema.parse(request.body);
      const signup = await findDemoSignupByEmail(request.user.email);

      const profile = await getDb()
        .selectFrom('users')
        .select(['full_name', 'company_name'])
        .where('id', '=', request.user.id)
        .where('tenant_id', '=', request.tenant.id)
        .executeTakeFirstOrThrow();

      const lead = await createLeadApplication({
        // Identity comes from the session, not the body — the form shows these
        // fields read-only and there is no reason to trust a copy of them.
        fullName: profile.full_name ?? request.user.email,
        email: request.user.email,
        company: profile.company_name ?? signup?.company ?? '—',
        teamSize: body.teamSize,
        phone: body.phone || null,
        message: body.message,
        locale: body.locale ?? null,
        pageUrl: '/demo-quota-modal',
        sourceIp: request.ip ?? null,
        demoSignupId: signup?.id ?? null,
      });

      if (signup) await markDemoSignup(signup.id, { status: 'converted' });

      // The lead is stored; a Resend outage costs the notification, never the lead.
      try {
        await sendLeadApplicationEmail(lead);
      } catch (error) {
        logger.error(
          { leadId: lead.id, error: (error as Error).message },
          'demo contact-sales stored but notification failed',
        );
      }

      return reply.status(201).send({ id: lead.id });
    },
  );

  /**
   * The super-admin list: every signup, with what each person has actually spent.
   *
   * Usage is one grouped query for the whole page rather than a query per row.
   */
  fastify.get(
    '/demo/signups',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { page, limit } = listQuerySchema.parse(request.query);
      const db = getDb();
      const tenantId = await demoTenantId();

      const [rows, totalRow, tenant] = await Promise.all([
        db
          .selectFrom('demo_signups')
          .selectAll()
          .orderBy('created_at', 'desc')
          .limit(limit)
          .offset((page - 1) * limit)
          .execute(),
        db
          .selectFrom('demo_signups')
          .select((eb) => eb.fn.countAll().as('count'))
          .executeTakeFirstOrThrow(),
        db
          .selectFrom('tenants')
          .select('settings')
          .where('id', '=', tenantId)
          .executeTakeFirstOrThrow(),
      ]);

      const userIds = rows.map((r) => r.user_id).filter((id): id is string => Boolean(id));

      const [usage, overrides] = await Promise.all([
        userIds.length
          ? db
              .selectFrom('usage_events')
              .select('user_id')
              .select((eb) => [
                eb.fn
                  .countAll<string>()
                  .filterWhere('event_type', 'in', USER_QUOTA_EVENT_TYPES.calls)
                  .as('calls'),
                eb.fn
                  .countAll<string>()
                  .filterWhere('event_type', 'in', USER_QUOTA_EVENT_TYPES.emails)
                  .as('emails'),
                eb.fn
                  .countAll<string>()
                  .filterWhere('event_type', 'in', USER_QUOTA_EVENT_TYPES.researches)
                  .as('researches'),
              ])
              .where('tenant_id', '=', tenantId)
              .where('user_id', 'in', userIds)
              .groupBy('user_id')
              .execute()
          : Promise.resolve([]),
        userIds.length
          ? db
              .selectFrom('demo_user_quota')
              .selectAll()
              .where('user_id', 'in', userIds)
              .execute()
          : Promise.resolve([]),
      ]);

      const usageByUser = new Map(usage.map((u) => [u.user_id, u]));
      const overrideByUser = new Map(overrides.map((o) => [o.user_id, o]));

      const data = rows.map((row) => {
        const used = row.user_id ? usageByUser.get(row.user_id) : undefined;
        const override = row.user_id ? overrideByUser.get(row.user_id) : undefined;
        const granted: DemoUserQuota = resolveUserQuota(
          override
            ? {
                ...(override.calls_granted !== null ? { calls: override.calls_granted } : {}),
                ...(override.emails_granted !== null ? { emails: override.emails_granted } : {}),
                ...(override.researches_granted !== null
                  ? { researches: override.researches_granted }
                  : {}),
                ...(override.tokens_granted !== null ? { tokens: override.tokens_granted } : {}),
              }
            : null,
          tenant.settings.demoUserQuota,
        );

        return {
          id: row.id,
          email: row.email,
          fullName: row.full_name,
          jobRole: row.job_role,
          company: row.company,
          country: row.country,
          locale: row.locale,
          referrer: row.referrer,
          utmSource: row.utm_source,
          utmMedium: row.utm_medium,
          utmCampaign: row.utm_campaign,
          landingPath: row.landing_path,
          status: row.status,
          userId: row.user_id,
          verifiedAt: row.verified_at?.toISOString() ?? null,
          createdAt: row.created_at.toISOString(),
          hasOverride: Boolean(override),
          used: {
            calls: Number(used?.calls ?? 0),
            emails: Number(used?.emails ?? 0),
            researches: Number(used?.researches ?? 0),
          },
          granted,
        };
      });

      return reply.send({ data, total: Number(totalRow.count), page, limit });
    },
  );

  fastify.patch(
    '/demo/signups/:id',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { status } = statusSchema.parse(request.body);

      const updated = await getDb()
        .updateTable('demo_signups')
        .set({ status })
        .where('id', '=', id)
        .returning('id')
        .executeTakeFirst();

      if (!updated) throw createAppError('NOT_FOUND', 'Signup not found', 404);
      return reply.send({ id: updated.id, status });
    },
  );

  /** The only write path in the system that can raise a demo user's cap. */
  fastify.patch(
    '/demo/quota/:userId',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const grant = grantSchema.parse(request.body);
      const tenantId = await demoTenantId();

      // Scoped to the demo tenant: this table must never become a way to hand a
      // paying tenant's user an allowance that nothing else in the app understands.
      const target = await getDb()
        .selectFrom('users')
        .select('id')
        .where('id', '=', userId)
        .where('tenant_id', '=', tenantId)
        .executeTakeFirst();

      if (!target) throw createAppError('NOT_FOUND', 'Demo user not found', 404);

      await upsertUserQuota(userId, grant, request.user.id);
      return reply.send({ ok: true });
    },
  );
}
