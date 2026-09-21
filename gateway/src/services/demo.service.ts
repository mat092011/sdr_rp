/**
 * The self-serve demo funnel's data layer: the shared tenant, the signup record,
 * and the per-user allowance overrides.
 *
 * Neither table is tenant-scoped, and deliberately so — a demo signup exists
 * before any account does, and a quota override belongs to one person. Reads are
 * super-admin only, which is what keeps them from leaking (see routes/demo).
 */
import { sql, type Insertable, type Selectable } from 'kysely';
import { getDb } from '../lib/db.js';
import { logger } from '../lib/logger.js';
import { createAppError } from '../types/index.js';
import type { DemoUserQuota } from '../types/index.js';
import type {
  DemoSignupStatus,
  DemoSignupTable,
  DemoUserQuotaTable,
  UserLanguage,
} from '../types/db.js';

export type DemoSignup = Selectable<DemoSignupTable>;

/**
 * Seeded by db/migrations/0024_demo_funnel.sql.
 *
 * Resolved by slug rather than an env var on purpose: an env var is one more
 * per-environment value to get wrong, and a wrong UUID would file demo users into
 * a real customer's tenant — quietly, and the worst failure available here.
 */
export const DEMO_TENANT_SLUG = 'demo-platform';

let cachedDemoTenantId: string | null = null;

/**
 * The shared demo tenant's id, cached for the process lifetime (the row's id never
 * changes; only its settings do, and those are read from `request.tenant`).
 *
 * Note that *enforcement* does not depend on this: enforceDemoUserQuota keys off
 * `settings.selfServeDemo`, so a failure here breaks signup and nothing else.
 */
export async function demoTenantId(): Promise<string> {
  if (cachedDemoTenantId) return cachedDemoTenantId;

  const row = await getDb()
    .selectFrom('tenants')
    .select(['id', 'demo_expires_at'])
    .where('slug', '=', DEMO_TENANT_SLUG)
    .executeTakeFirst();

  if (!row) {
    throw createAppError('DEMO_UNAVAILABLE', 'The demo is not available right now', 503);
  }

  // rejectIfExpired() in demo.plugin.ts runs first for every plan='demo' tenant, so
  // a timestamp here 403s every demo user the moment it passes — with no other
  // symptom. Loud, because the failure it causes is silent.
  if (row.demo_expires_at) {
    logger.error(
      { tenantId: row.id, demoExpiresAt: row.demo_expires_at },
      'demo tenant has a demo_expires_at — every demo user will 403 DEMO_EXPIRED once it passes; it must be NULL',
    );
  }

  cachedDemoTenantId = row.id;
  return row.id;
}

/**
 * `COALESCE(EXCLUDED.col, demo_signups.col)` — take the incoming value, but keep
 * what is already stored when the incoming one is null. Last *known* touch wins.
 */
function keepKnown(column: string) {
  return sql<string | null>`coalesce(excluded.${sql.ref(column)}, demo_signups.${sql.ref(column)})`;
}

export interface DemoSignupInput {
  email: string;
  fullName: string;
  jobRole: DemoSignupTable['job_role'];
  company: string;
  country: string;
  consentVersion: string;
  locale: UserLanguage | null;
  referrer: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  landingPath: string | null;
  sourceIp: string | null;
}

/**
 * Record a signup, or refresh the one that already exists for this address.
 *
 * Idempotent by construction: the unique index on `lower(email)` is what makes a
 * second press of the button return the same row instead of creating a second
 * registration. A disabled button does not survive two tabs, a mid-flight refresh
 * or a retried request; this does.
 *
 * The update deliberately preserves `created_at`, `user_id` and `verified_at` — a
 * returning visitor re-filling the form must not un-verify their own account — but
 * refreshes the profile and the attribution, because the latest visit is the one
 * that converted.
 */
export async function upsertDemoSignup(input: DemoSignupInput): Promise<DemoSignup> {
  const values: Insertable<DemoSignupTable> = {
    email: input.email,
    full_name: input.fullName,
    job_role: input.jobRole,
    company: input.company,
    country: input.country,
    consent_at: new Date(),
    consent_version: input.consentVersion,
    locale: input.locale,
    referrer: input.referrer,
    utm_source: input.utmSource,
    utm_medium: input.utmMedium,
    utm_campaign: input.utmCampaign,
    utm_term: input.utmTerm,
    utm_content: input.utmContent,
    landing_path: input.landingPath,
    source_ip: input.sourceIp,
  };

  return getDb()
    .insertInto('demo_signups')
    .values(values)
    // demo_signups_email_key is an expression index, so the conflict target has to
    // repeat the expression — naming the column would not let Postgres infer it.
    .onConflict((oc) =>
      oc.expression(sql`lower(email)`).doUpdateSet({
        // The profile is overwritten outright: the latest answer is the one they mean.
        full_name: values.full_name,
        job_role: values.job_role,
        company: values.company,
        country: values.country,
        consent_at: values.consent_at,
        consent_version: values.consent_version,
        locale: values.locale,
        // Attribution is not. A second visit that arrives with no campaign — a
        // direct return, or a refresh that dropped the query string — must not
        // erase the source that actually brought this person in the first time.
        referrer: keepKnown('referrer'),
        utm_source: keepKnown('utm_source'),
        utm_medium: keepKnown('utm_medium'),
        utm_campaign: keepKnown('utm_campaign'),
        utm_term: keepKnown('utm_term'),
        utm_content: keepKnown('utm_content'),
        landing_path: keepKnown('landing_path'),
        source_ip: keepKnown('source_ip'),
      }),
    )
    .returningAll()
    .executeTakeFirstOrThrow();
}

export async function findDemoSignupByEmail(email: string): Promise<DemoSignup | null> {
  const row = await getDb()
    .selectFrom('demo_signups')
    .selectAll()
    .where('email', '=', email.toLowerCase())
    .executeTakeFirst();
  return row ?? null;
}

export async function markDemoSignup(
  id: string,
  patch: { status?: DemoSignupStatus; userId?: string; verified?: boolean },
): Promise<void> {
  await getDb()
    .updateTable('demo_signups')
    .set({
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.userId ? { user_id: patch.userId } : {}),
      ...(patch.verified ? { verified_at: new Date() } : {}),
    })
    .where('id', '=', id)
    .execute();
}

/** The super-admin's per-user override, or null when nobody has granted anything. */
export async function getUserQuotaOverride(userId: string): Promise<Partial<DemoUserQuota> | null> {
  const row = await getDb()
    .selectFrom('demo_user_quota')
    .select(['calls_granted', 'emails_granted', 'researches_granted', 'tokens_granted'])
    .where('user_id', '=', userId)
    .executeTakeFirst();

  if (!row) return null;

  // Nulls are dropped rather than passed through as zero: a null column means "no
  // override for this feature", and resolveUserQuota's `??` chain depends on it.
  return {
    ...(row.calls_granted !== null ? { calls: row.calls_granted } : {}),
    ...(row.emails_granted !== null ? { emails: row.emails_granted } : {}),
    ...(row.researches_granted !== null ? { researches: row.researches_granted } : {}),
    ...(row.tokens_granted !== null ? { tokens: row.tokens_granted } : {}),
  };
}

export interface QuotaGrant {
  calls?: number | null;
  emails?: number | null;
  researches?: number | null;
  tokens?: number | null;
  notes?: string | null;
}

/** The column each grant key writes to. Also the list of keys a grant may carry. */
const QUOTA_COLUMNS = {
  calls: 'calls_granted',
  emails: 'emails_granted',
  researches: 'researches_granted',
  tokens: 'tokens_granted',
  notes: 'notes',
} as const satisfies Record<keyof QuotaGrant, keyof DemoUserQuotaTable>;

/**
 * The columns one grant writes, and only those.
 *
 * Pure, so the absent/null distinction is pinned by a test rather than by whoever
 * next edits the upsert around it.
 */
export function quotaPatch(grant: QuotaGrant): Partial<Insertable<DemoUserQuotaTable>> {
  const keys = (Object.keys(QUOTA_COLUMNS) as (keyof QuotaGrant)[]).filter((key) => key in grant);
  return Object.fromEntries(
    keys.map((key) => [QUOTA_COLUMNS[key], grant[key] ?? null]),
  ) as Partial<Insertable<DemoUserQuotaTable>>;
}

/**
 * The only write path in the system that can raise a demo user's cap.
 *
 * A key the caller left out is left alone; only an explicit `null` clears one back
 * to the tenant default. The two used to collapse into the same `null` before the
 * upsert, so the update branch rewrote all five columns every time — and the admin
 * form, which sends only the boxes that were filled in, wiped the other allowances
 * and the notes on every save while telling the operator "leave a box empty to keep
 * the current value".
 */
export async function upsertUserQuota(
  userId: string,
  grant: QuotaGrant,
  grantedBy: string,
): Promise<void> {
  const patch = quotaPatch(grant);

  // Nothing to change, and an insert would create an all-null row that reads as an
  // override in the admin list.
  if (Object.keys(patch).length === 0) return;

  const values: Insertable<DemoUserQuotaTable> = {
    user_id: userId,
    calls_granted: null,
    emails_granted: null,
    researches_granted: null,
    tokens_granted: null,
    notes: null,
    granted_by: grantedBy,
    ...patch,
  };

  await getDb()
    .insertInto('demo_user_quota')
    .values(values)
    .onConflict((oc) =>
      oc.column('user_id').doUpdateSet({
        ...patch,
        granted_by: grantedBy,
        updated_at: new Date(),
      }),
    )
    .execute();
}

/** How many seats the shared tenant is still willing to hand out. */
export async function demoSeatsUsed(tenantId: string): Promise<number> {
  const result = await getDb()
    .selectFrom('users')
    .select((eb) => eb.fn.countAll().as('count'))
    .where('tenant_id', '=', tenantId)
    .executeTakeFirstOrThrow();
  return Number(result.count);
}
