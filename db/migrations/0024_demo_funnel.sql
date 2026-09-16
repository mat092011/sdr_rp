-- Self-serve demo funnel: the /demo landing page, its OTP sign-in, and the hard
-- per-user cap that makes handing out AI credit to strangers affordable.
--
-- Three parts: who registered (demo_signups), what a super-admin granted them
-- (demo_user_quota), and the shared tenant they all live in.
--
-- Note what is NOT here: a `used` counter. Usage is counted from usage_events,
-- which is append-only and has no delete route, so a demo user has no way back
-- to more quota. A stored counter would drift from the event log the first time
-- usageService.track() swallowed an error — it never throws by design — and
-- leave two answers to "how much did they use".

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. The registration record
-- ─────────────────────────────────────────────────────────────────────────────
--
-- Like lead_applications, this is written before any account exists and is
-- therefore not scoped to a tenant: there is nothing to scope it to. Reads are
-- super-admin only, which is what keeps it from leaking anywhere.

CREATE TABLE IF NOT EXISTS public.demo_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Stored lowercased and trimmed by the route; the unique index below assumes it.
  email     text NOT NULL,
  full_name text NOT NULL,

  -- `job_role`, not `role`: `role` already means tenant role on public.users and
  -- the collision would be permanent.
  job_role text NOT NULL
    CHECK (job_role IN ('sdr', 'ae', 'sales_manager', 'head_of_sales', 'founder', 'other')),
  company text NOT NULL,
  -- ISO-3166-1 alpha-2, uppercased by the route.
  country text NOT NULL CHECK (char_length(country) = 2),

  -- A boolean cannot answer "when did they consent, and to what". Both are the
  -- questions actually asked of a consent record, so both are stored.
  consent_at      timestamptz NOT NULL,
  consent_version text NOT NULL,

  -- Provenance. Supplied by the browser, so trusted for attribution and nothing else.
  locale text CHECK (locale IN ('en', 'de', 'ru', 'uk')),
  referrer     text,
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  utm_term     text,
  utm_content  text,
  landing_path text,
  -- Kept for abuse triage only; the route is per-IP rate limited already.
  source_ip text,

  -- Filled once the code is verified and the seat is granted. ON DELETE SET NULL
  -- so deleting a demo user keeps the record of them having signed up.
  user_id     uuid REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at timestamptz,

  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'activated', 'existing_user', 'exhausted', 'converted', 'blocked')),

  created_at timestamptz NOT NULL DEFAULT now()
);

-- The double-submit guarantee. A disabled button does not survive two tabs, a
-- refresh mid-flight or a retried request; ON CONFLICT does. Everything else in
-- the funnel's idempotency rests on this index.
CREATE UNIQUE INDEX IF NOT EXISTS demo_signups_email_key ON public.demo_signups (lower(email));

-- The only read: the super-admin list, newest first.
CREATE INDEX IF NOT EXISTS demo_signups_created_idx ON public.demo_signups (created_at DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Per-user allowance overrides
-- ─────────────────────────────────────────────────────────────────────────────
--
-- Only the *allowance*, never the usage. A row exists only where a super-admin
-- has acted, so granted_by is always meaningful and a NULL column means "no
-- override, use the tenant default" rather than "nobody has looked at this yet".
--
-- Not tenants.settings: that is per tenant, and the whole point of this table is
-- raising the cap for one person without raising it for everyone.

CREATE TABLE IF NOT EXISTS public.demo_user_quota (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,

  calls_granted      integer CHECK (calls_granted      >= 0),
  emails_granted     integer CHECK (emails_granted     >= 0),
  researches_granted integer CHECK (researches_granted >= 0),
  tokens_granted     integer CHECK (tokens_granted     >= 0),

  notes      text,
  granted_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- No index on usage_events is added for the lifetime count: idx_usage_events_user
-- (user_id, created_at DESC) already gives a tight range scan, and a demo user's
-- row count is bounded by the quota. A (user_id, event_type) index would tax every
-- insert on the largest table in the schema to save a filter over tens of rows.

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Link a contact-sales request back to the demo account that made it
-- ─────────────────────────────────────────────────────────────────────────────
--
-- Nullable, so the public marketing form (which has no session) is unaffected.
-- Turns "which demo account became this lead" from an email string match into a join.

ALTER TABLE public.lead_applications
  ADD COLUMN IF NOT EXISTS demo_signup_id uuid REFERENCES public.demo_signups(id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. The shared demo tenant
-- ─────────────────────────────────────────────────────────────────────────────
--
-- Seeded here rather than by a script (forgotten on a new environment, and the
-- funnel 500s in production) or through the admin UI (POST /tenants also mints an
-- owner identity and sends an invite email, neither of which this tenant wants).
--
-- Three values are load-bearing:
--
--   demo_expires_at MUST stay NULL. rejectIfExpired() in demo.plugin.ts runs first
--   for every plan='demo' tenant, so any timestamp here 403s every demo user the
--   instant it passes and kills the funnel silently. Expiry in this funnel is
--   per-user and is spelled demoUserQuota.
--
--   demoLimits are raised to abuse ceilings. They are tenant-wide and this tenant
--   is shared, so at the usual 3/5/2 the *third* demo user of the day would get
--   nothing. The real cap is demoUserQuota, enforced per user and for life.
--
--   selfServeDemo is what enforcement keys off — not plan='demo' (which would
--   impose a lifetime cap on today's bespoke pilot tenants) and not the id (which
--   would couple enforcement to a lookup). A second self-serve tenant therefore
--   needs no code change.

INSERT INTO public.tenants (name, slug, plan, is_active, demo_expires_at, max_users, settings)
VALUES (
  'Neurobound Demo',
  'demo-platform',
  'demo',
  true,
  NULL,
  -- Capacity fuse checked by POST /demo/activate, not a seat limit anyone pays for.
  5000,
  '{
    "selfServeDemo": true,
    "features": { "realtimeTrain": true },
    "demoLimits": {
      "emailsPerDay": 100000,
      "researchesPerDay": 100000,
      "callsPerDay": 100000,
      "tokensPerDay": 50000000
    },
    "demoUserQuota": { "calls": 3, "emails": 5, "researches": 5, "tokens": 300000 }
  }'::jsonb
)
ON CONFLICT (slug) DO NOTHING;
