-- Development fixtures for the Super Admin surface.
--
-- `seed.sql` stays minimal: the two tenants an app needs to start. This file is
-- the opposite — enough rows that every Super Admin tab renders its real layout
-- instead of an empty state, so the screen can be audited and restyled against
-- something that looks like production.
--
-- Applied on its own, never by a deploy:
--
--     bun run db:fixtures
--
-- Idempotent. Every row has a fixed id in the `dddddddd-…` range, so re-running
-- refreshes rather than duplicates, and nothing here can collide with a real id.
-- Slugs carry an `fx-` prefix for the same reason: slug is unique, so a fixture
-- sharing a name with a tenant somebody already made by hand would abort the
-- whole transaction on a constraint that `ON CONFLICT (id)` cannot see.

-- ── Tenants: one per plan, plus the states the badges have to render ─────────
INSERT INTO tenants (id, name, slug, plan, is_active, demo_expires_at, max_users, settings, created_at)
VALUES
  ('dddddddd-0000-0000-0000-000000000101', 'Northwind Trading', 'fx-northwind', 'starter',    true,  NULL, 10,
   '{"features": {"generate": true, "research": true, "train": false}}', now() - interval '120 days'),
  ('dddddddd-0000-0000-0000-000000000102', 'Initech',           'fx-initech',   'pro',        true,  NULL, 50,
   '{"features": {"generate": true, "research": true, "train": true}}',  now() - interval '80 days'),
  ('dddddddd-0000-0000-0000-000000000103', 'Globex',            'fx-globex',    'enterprise', false, NULL, 500,
   '{"features": {"generate": true, "research": true, "train": true}}',  now() - interval '400 days'),
  -- An expired demo: the plan badge and the status badge disagree on purpose.
  ('dddddddd-0000-0000-0000-000000000104', 'Umbrella (expired)', 'fx-umbrella', 'demo',       true,  now() - interval '3 days', 5,
   '{"features": {"generate": true, "research": false, "train": false}, "demoLimits": {"emailsPerDay": 3, "researchesPerDay": 5, "callsPerDay": 2, "tokensPerDay": 50000}}',
   now() - interval '20 days')
ON CONFLICT (id) DO UPDATE
  SET name = EXCLUDED.name, plan = EXCLUDED.plan, is_active = EXCLUDED.is_active,
      demo_expires_at = EXCLUDED.demo_expires_at, settings = EXCLUDED.settings;

-- ── Users: every role, plus inactive, unassigned and auth-only ──────────────
-- `users.id` is a foreign key to `auth_user.id`, so each fixture needs an identity
-- row. None of them get an `auth_account`, which is where the password lives — so
-- they fill the list without being accounts anyone can sign in as.
-- `bun run local:admin` still owns the one identity that can log in.
INSERT INTO auth_user ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
VALUES
  ('dddddddd-0000-0000-0000-000000000201', 'Bill Lumbergh',       'owner@initech.test',  true,  now(), now()),
  ('dddddddd-0000-0000-0000-000000000202', 'Peter Gibbons',       'admin@initech.test',  true,  now(), now()),
  ('dddddddd-0000-0000-0000-000000000203', 'Samir Nagheenanajar', 'rep@initech.test',    true,  now(), now()),
  ('dddddddd-0000-0000-0000-000000000204', 'Milton Waddams',      'left@initech.test',   true,  now(), now()),
  ('dddddddd-0000-0000-0000-000000000205', 'Ada Kowalski',        'solo@northwind.test', true,  now(), now()),
  ('dddddddd-0000-0000-0000-000000000206', 'No Tenant Yet',       'orphan@example.test', false, now(), now()),
  -- Deliberately has no `users` row: the Users tab renders an "Auth only" badge
  -- for an identity that never became a member of a tenant.
  ('dddddddd-0000-0000-0000-000000000207', 'Signed Up, Never Joined', 'authonly@example.test', true, now(), now())
ON CONFLICT ("id") DO UPDATE
  SET "name" = EXCLUDED."name", "email" = EXCLUDED."email", "updatedAt" = now();
INSERT INTO users (id, tenant_id, email, full_name, role, is_active, language, created_at, last_seen_at)
VALUES
  ('dddddddd-0000-0000-0000-000000000201', 'dddddddd-0000-0000-0000-000000000102', 'owner@initech.test',   'Bill Lumbergh',   'owner', true,  'en', now() - interval '80 days', now() - interval '2 hours'),
  ('dddddddd-0000-0000-0000-000000000202', 'dddddddd-0000-0000-0000-000000000102', 'admin@initech.test',   'Peter Gibbons',   'admin', true,  'de', now() - interval '60 days', now() - interval '1 day'),
  ('dddddddd-0000-0000-0000-000000000203', 'dddddddd-0000-0000-0000-000000000102', 'rep@initech.test',     'Samir Nagheenanajar', 'user', true, 'ru', now() - interval '30 days', now() - interval '9 days'),
  ('dddddddd-0000-0000-0000-000000000204', 'dddddddd-0000-0000-0000-000000000102', 'left@initech.test',    'Milton Waddams',  'user',  false, 'en', now() - interval '200 days', now() - interval '150 days'),
  ('dddddddd-0000-0000-0000-000000000205', 'dddddddd-0000-0000-0000-000000000101', 'solo@northwind.test',  'Ada Kowalski',    'owner', true,  'uk', now() - interval '120 days', now() - interval '4 days'),
  -- Unassigned: the tab renders a badge for exactly this state.
  ('dddddddd-0000-0000-0000-000000000206', NULL,                                    'orphan@example.test',  'No Tenant Yet',   'user',  true,  'en', now() - interval '5 days', NULL)
ON CONFLICT (id) DO UPDATE
  SET tenant_id = EXCLUDED.tenant_id, full_name = EXCLUDED.full_name, role = EXCLUDED.role,
      is_active = EXCLUDED.is_active, language = EXCLUDED.language, last_seen_at = EXCLUDED.last_seen_at;

-- ── Problem reports: one per category, which is also one per ramp slot ──────
INSERT INTO problem_reports (id, tenant_id, user_id, category, description, page_url, metadata, created_at)
VALUES
  ('dddddddd-0000-0000-0000-000000000301', 'dddddddd-0000-0000-0000-000000000102', 'dddddddd-0000-0000-0000-000000000201', 'technical',   'Call drops after about a minute on Safari, no error shown.', '/train', '{}', now() - interval '2 hours'),
  ('dddddddd-0000-0000-0000-000000000302', 'dddddddd-0000-0000-0000-000000000102', 'dddddddd-0000-0000-0000-000000000202', 'ai_behavior', 'The buyer agrees with everything and never objects.',        '/train', '{}', now() - interval '1 day'),
  ('dddddddd-0000-0000-0000-000000000303', 'dddddddd-0000-0000-0000-000000000101', 'dddddddd-0000-0000-0000-000000000205', 'visual',      'Sidebar labels are cut off at 1280 in German.',             '/dashboard', '{}', now() - interval '3 days'),
  ('dddddddd-0000-0000-0000-000000000304', 'dddddddd-0000-0000-0000-000000000102', 'dddddddd-0000-0000-0000-000000000203', 'language',    'Report headings stay in English when the UI is Russian.',    '/report', '{}', now() - interval '9 days')
ON CONFLICT (id) DO UPDATE
  SET category = EXCLUDED.category, description = EXCLUDED.description, created_at = EXCLUDED.created_at;

-- ── Lead applications: one per status, which covers the ramp and the neutral ─
INSERT INTO lead_applications (id, full_name, email, company, team_size, phone, message, locale, page_url, status, created_at)
VALUES
  ('dddddddd-0000-0000-0000-000000000401', 'Marta Novak',  'marta@vertex.test',  'Vertex Labs',   '11-50',  '+49 30 123456', 'We run outbound for three products and want to try the simulator.', 'de', '/de/contact', 'new',       now() - interval '4 hours'),
  ('dddddddd-0000-0000-0000-000000000402', 'Tom Reilly',   'tom@fielding.test',  'Fielding Group','1-10',   NULL,            'Two reps, no training budget. Is there a small plan?',              'en', '/contact',    'contacted', now() - interval '2 days'),
  ('dddddddd-0000-0000-0000-000000000403', 'Olena Shevchenko', 'olena@kyivsoft.test', 'KyivSoft', '51-200', '+380 44 1234',  'Looking to replace a manual call-review process.',                  'uk', '/uk/contact', 'qualified', now() - interval '6 days'),
  ('dddddddd-0000-0000-0000-000000000404', 'Sergey Orlov', 'sergey@atlas.test',  'Atlas Media',   '200+',   NULL,            'Signed, onboarding in two weeks.',                                  'ru', '/ru/contact', 'won',       now() - interval '21 days'),
  ('dddddddd-0000-0000-0000-000000000405', 'Dana White',   'dana@peak.test',     'Peak Systems',  '11-50',  NULL,            'Went with an incumbent vendor.',                                    'en', '/contact',    'lost',      now() - interval '35 days')
ON CONFLICT (id) DO UPDATE
  SET status = EXCLUDED.status, message = EXCLUDED.message, created_at = EXCLUDED.created_at;

-- ── Usage: fourteen days for two tenants, so the Usage tab has a shape ──────
INSERT INTO usage_daily (tenant_id, date, emails_generated, signals_researched, calls_completed, tokens_in, tokens_out, active_users, cost_usd)
SELECT t.id,
       (current_date - g)::date,
       (12 + (g * 7) % 23)::int,
       (4 + (g * 3) % 11)::int,
       (1 + (g * 5) % 7)::int,
       (18000 + (g * 1300) % 40000)::bigint,
       (6000 + (g * 900) % 15000)::bigint,
       (2 + g % 4)::int,
       round((0.40 + (g % 9) * 0.17)::numeric, 2)
FROM generate_series(0, 13) AS g,
     (VALUES ('dddddddd-0000-0000-0000-000000000102'::uuid),
             ('dddddddd-0000-0000-0000-000000000101'::uuid)) AS t(id)
ON CONFLICT (tenant_id, date) DO UPDATE
  SET emails_generated = EXCLUDED.emails_generated, signals_researched = EXCLUDED.signals_researched,
      calls_completed = EXCLUDED.calls_completed, tokens_in = EXCLUDED.tokens_in,
      tokens_out = EXCLUDED.tokens_out, active_users = EXCLUDED.active_users, cost_usd = EXCLUDED.cost_usd;

-- ── Latency: `latency_stats()` reads these metadata keys off usage_events ────
-- Three bands on purpose, because `p95Class` in LatencyTab colours at 2000 and
-- 5000 ms: transcription lands healthy, the LLM leg lands in the warning band and
-- TTS above the danger threshold. Without a spread, two of the three colours in
-- that table can never be seen.
INSERT INTO usage_events (id, tenant_id, user_id, event_type, feature, tokens_in, tokens_out, ai_provider, ai_model, metadata, created_at, cost_usd)
SELECT
  ('dddddddd-0000-0000-0001-' || lpad(g::text, 12, '0'))::uuid,
  'dddddddd-0000-0000-0000-000000000102',
  'dddddddd-0000-0000-0000-000000000201',
  'call_turn', 'train',
  400 + g, 120 + g,
  CASE WHEN g % 2 = 0 THEN 'openai' ELSE 'cartesia' END,
  CASE WHEN g % 2 = 0 THEN 'gpt-5.6-luna' ELSE 'sonic-3' END,
  jsonb_build_object(
    'sttMs',      (600  + (g * 37) % 900)::text,
    'llmTtfbMs',  (900  + (g * 53) % 700)::text,
    'llmTotalMs', (2100 + (g * 91) % 2400)::text,
    'ttsTtfbMs',  (4200 + (g * 67) % 2600)::text
  ),
  now() - make_interval(hours => g),
  round((0.004 + (g % 5) * 0.002)::numeric, 4)
FROM generate_series(1, 40) AS g
ON CONFLICT (id) DO UPDATE
  SET metadata = EXCLUDED.metadata, created_at = EXCLUDED.created_at;

-- ── Demo funnel: one signup per status, which is one per badge colour ────────
-- The tenant is NOT an `fx-` fixture. `demoTenantId()` looks it up by the exact
-- slug `demo-platform`, and migration 0024 already inserts it, so these rows join
-- to that row by slug rather than hard-coding the id it happened to be given.
--
-- Every verified signup needs a `users` row (the list joins usage through it) and
-- therefore an `auth_user` row, on the same no-`auth_account` footing as above.
INSERT INTO auth_user ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
VALUES
  ('dddddddd-0000-0000-0000-000000000301', 'Dana Whitfield', 'dana@aurorashift.test',  true, now(), now()),
  ('dddddddd-0000-0000-0000-000000000302', 'Luca Marchetti', 'luca@bellcurve.test',    true, now(), now()),
  ('dddddddd-0000-0000-0000-000000000303', 'Priya Raman',    'priya@northwind.test',   true, now(), now()),
  ('dddddddd-0000-0000-0000-000000000304', 'Tomas Berg',     'tomas@vinterhus.test',   true, now(), now()),
  ('dddddddd-0000-0000-0000-000000000305', 'Nadia Haddad',   'nadia@cedarline.test',   true, now(), now()),
  ('dddddddd-0000-0000-0000-000000000306', 'Greg Poulos',    'greg@scrapeworks.test',  true, now(), now())
ON CONFLICT ("id") DO UPDATE
  SET "name" = EXCLUDED."name", "email" = EXCLUDED."email", "updatedAt" = now();

INSERT INTO users (id, tenant_id, email, full_name, role, is_active, language, created_at, last_seen_at)
SELECT u.id, (SELECT id FROM tenants WHERE slug = 'demo-platform'), u.email, u.full_name, 'user', u.is_active, u.lang,
       now() - make_interval(days => u.age_days), now() - make_interval(days => u.seen_days)
FROM (VALUES
  ('dddddddd-0000-0000-0000-000000000301'::uuid, 'dana@aurorashift.test',  'Dana Whitfield', true,  'en', 9,  0),
  ('dddddddd-0000-0000-0000-000000000302'::uuid, 'luca@bellcurve.test',    'Luca Marchetti', true,  'de', 21, 2),
  ('dddddddd-0000-0000-0000-000000000303'::uuid, 'priya@northwind.test',   'Priya Raman',    true,  'en', 14, 1),
  ('dddddddd-0000-0000-0000-000000000304'::uuid, 'tomas@vinterhus.test',   'Tomas Berg',     true,  'uk', 30, 6),
  ('dddddddd-0000-0000-0000-000000000305'::uuid, 'nadia@cedarline.test',   'Nadia Haddad',   true,  'en', 4,  0),
  ('dddddddd-0000-0000-0000-000000000306'::uuid, 'greg@scrapeworks.test',  'Greg Poulos',    false, 'ru', 2,  2)
) AS u(id, email, full_name, is_active, lang, age_days, seen_days)
ON CONFLICT (id) DO UPDATE
  SET tenant_id = EXCLUDED.tenant_id, is_active = EXCLUDED.is_active, last_seen_at = EXCLUDED.last_seen_at;

-- `pending` is the only row with no user_id: nobody has entered the code, so there
-- is no account to grant anything to. That is the branch the grant form hides behind.
INSERT INTO demo_signups (id, email, full_name, job_role, company, country, consent_at, consent_version,
                          locale, referrer, utm_source, utm_medium, utm_campaign, landing_path,
                          user_id, verified_at, status, created_at)
VALUES
  ('dddddddd-0000-0000-0000-000000000401', 'oliver@freightpath.test', 'Oliver Nkemdirim', 'sdr',           'Freightpath',  'NG', now() - interval '2 hours', 'v1',
   'en', 'https://news.ycombinator.com/', 'hn',        'referral', 'launch-day',  '/',          NULL, NULL, 'pending', now() - interval '2 hours'),
  ('dddddddd-0000-0000-0000-000000000402', 'dana@aurorashift.test',   'Dana Whitfield',   'head_of_sales', 'AuroraShift',  'US', now() - interval '9 days',  'v1',
   'en', 'https://www.google.com/',       'google',    'cpc',      'brand-us',    '/pricing',
   'dddddddd-0000-0000-0000-000000000301', now() - interval '9 days', 'activated', now() - interval '9 days'),
  ('dddddddd-0000-0000-0000-000000000403', 'luca@bellcurve.test',     'Luca Marchetti',   'ae',            'Bell Curve',   'IT', now() - interval '21 days', 'v1',
   'de', '',                              'linkedin',  'social',   'founder-post','/de',
   'dddddddd-0000-0000-0000-000000000302', now() - interval '21 days', 'existing_user', now() - interval '21 days'),
  -- At the cap: three call_started events against a demoUserQuota of 3 calls.
  ('dddddddd-0000-0000-0000-000000000404', 'priya@northwind.test',    'Priya Raman',      'sales_manager', 'Northwind',    'IN', now() - interval '14 days', 'v1',
   'en', '',                              'newsletter','email',    'weekly-42',   '/platform',
   'dddddddd-0000-0000-0000-000000000303', now() - interval '14 days', 'exhausted', now() - interval '14 days'),
  ('dddddddd-0000-0000-0000-000000000405', 'tomas@vinterhus.test',    'Tomas Berg',       'founder',       'Vinterhus',    'SE', now() - interval '30 days', 'v1',
   'uk', 'https://t.me/',                 'telegram',  'social',   'community',   '/uk/pricing',
   'dddddddd-0000-0000-0000-000000000304', now() - interval '30 days', 'converted', now() - interval '30 days'),
  ('dddddddd-0000-0000-0000-000000000406', 'greg@scrapeworks.test',   'Greg Poulos',      'other',         'Scrapeworks',  'CY', now() - interval '2 days',  'v1',
   'ru', '',                              '',          '',         '',            '/ru',
   'dddddddd-0000-0000-0000-000000000306', now() - interval '2 days', 'blocked', now() - interval '2 days'),
  -- Verified but idle, and carrying a raised allowance: the only row whose panel
  -- says "A custom allowance is already set."
  ('dddddddd-0000-0000-0000-000000000407', 'nadia@cedarline.test',    'Nadia Haddad',     'sales_manager', 'Cedarline',    'AE', now() - interval '4 days',  'v1',
   'en', 'https://www.bing.com/',         'bing',      'organic',  '',            '/platform',
   'dddddddd-0000-0000-0000-000000000305', now() - interval '4 days', 'pending', now() - interval '4 days')
ON CONFLICT (id) DO UPDATE
  SET status = EXCLUDED.status, user_id = EXCLUDED.user_id, verified_at = EXCLUDED.verified_at,
      utm_source = EXCLUDED.utm_source, utm_campaign = EXCLUDED.utm_campaign,
      landing_path = EXCLUDED.landing_path, created_at = EXCLUDED.created_at;

INSERT INTO demo_user_quota (user_id, calls_granted, emails_granted, researches_granted, tokens_granted, notes, updated_at)
VALUES ('dddddddd-0000-0000-0000-000000000305', 10, 25, 25, 1000000, 'Fixture: raised after a sales call', now())
ON CONFLICT (user_id) DO UPDATE
  SET calls_granted = EXCLUDED.calls_granted, emails_granted = EXCLUDED.emails_granted,
      researches_granted = EXCLUDED.researches_granted, tokens_granted = EXCLUDED.tokens_granted,
      notes = EXCLUDED.notes, updated_at = now();

-- Spend, so the header's `used/granted` is not a column of zeros. Priya sits exactly
-- on the 3-call cap (`quotaVerdict` treats `used === limit` as exhausted), Dana is
-- mid-trial, Luca has barely started.
INSERT INTO usage_events (id, tenant_id, user_id, event_type, feature, tokens_in, tokens_out, ai_provider, ai_model, created_at, cost_usd)
SELECT
  ('dddddddd-0000-0000-0002-' || lpad(row_number() OVER ()::text, 12, '0'))::uuid,
  (SELECT id FROM tenants WHERE slug = 'demo-platform'),
  e.user_id, e.event_type, e.feature, 300, 150, 'openai', 'gpt-5.6-luna',
  now() - make_interval(hours => e.hours_ago), 0.0032
FROM (VALUES
  ('dddddddd-0000-0000-0000-000000000303'::uuid, 'call_started',     'train',    30),
  ('dddddddd-0000-0000-0000-000000000303'::uuid, 'call_started',     'train',    28),
  ('dddddddd-0000-0000-0000-000000000303'::uuid, 'call_started',     'train',    26),
  ('dddddddd-0000-0000-0000-000000000303'::uuid, 'email_generated',  'generate', 24),
  ('dddddddd-0000-0000-0000-000000000303'::uuid, 'signal_researched','research', 22),
  ('dddddddd-0000-0000-0000-000000000301'::uuid, 'call_started',     'train',    18),
  ('dddddddd-0000-0000-0000-000000000301'::uuid, 'email_generated',  'generate', 16),
  ('dddddddd-0000-0000-0000-000000000301'::uuid, 'email_generated',  'generate', 15),
  ('dddddddd-0000-0000-0000-000000000301'::uuid, 'signal_researched','research', 14),
  ('dddddddd-0000-0000-0000-000000000302'::uuid, 'email_generated',  'generate', 40)
) AS e(user_id, event_type, feature, hours_ago)
ON CONFLICT (id) DO UPDATE
  SET created_at = EXCLUDED.created_at;

-- ---------------------------------------------------------------------------
-- Super-admin warning states.
--
-- Added because nothing in this file exercised them: every panel that reports
-- a problem rendered its healthy branch locally, so the only way to see the
-- flagged version was to intercept the response in the browser. These are the
-- branches that matter operationally, and they were the ones nobody could look
-- at without faking data.
-- ---------------------------------------------------------------------------

-- E8: a tenant whose HD voice engine fell back to Standard. `tenantsWithRecentTtsFallback`
-- looks back exactly one hour, so this row is deliberately minutes old — it shows the
-- warning right after a reset, which is when the fixture is worth having, and ages out
-- of its own accord rather than pretending to be a permanent state.
INSERT INTO usage_events (id, tenant_id, user_id, event_type, feature, tokens_in, tokens_out, ai_provider, ai_model, metadata, created_at)
VALUES (
  'dddddddd-0000-0000-0005-000000000001'::uuid,
  'dddddddd-0000-0000-0000-000000000104',   -- fx-umbrella
  'dddddddd-0000-0000-0000-000000000201',
  'tts_generated', 'train', 0, 0, 'cartesia', 'sonic-3',
  jsonb_build_object('fellBack', 'true', 'reason', 'cartesia_timeout'),
  now() - interval '6 minutes'
)
ON CONFLICT (id) DO UPDATE SET created_at = EXCLUDED.created_at;

-- Generate quality: 20 events over the last six days, shaped so every panel on the tab
-- has something to say. 8 of 20 retried (past the one-in-four mark that turns the stat
-- amber), 3 suppressed, 2 that failed validation after the repair attempt, and hard and
-- soft violations whose second-half counts differ from the first so the trend list is
-- non-empty. `gateEnabled` is 'false' throughout: the advisory note is the state every
-- environment is actually in, since admissionGate is off by default.
INSERT INTO usage_events (id, tenant_id, user_id, event_type, feature, tokens_in, tokens_out, ai_provider, ai_model, metadata, created_at, cost_usd)
SELECT
  ('dddddddd-0000-0000-0006-' || lpad(g::text, 12, '0'))::uuid,
  'dddddddd-0000-0000-0000-000000000101',   -- fx-northwind
  'dddddddd-0000-0000-0000-000000000201',
  CASE WHEN g % 5 = 0 THEN 'sequence_generated' ELSE 'email_generated' END,
  CASE WHEN g % 5 = 0 THEN 'sequences' ELSE 'generate' END,
  1800 + g * 40, 300 + g * 9, 'openai-compatible', 'gpt-5.6-luna',
  jsonb_build_object(
    'gateEnabled',     'false',
    'suppressed',      CASE WHEN g IN (4, 11, 17) THEN 'true' ELSE 'false' END,
    'valid',           CASE WHEN g IN (7, 15) THEN 'false' ELSE 'true' END,
    'retried',         CASE WHEN g % 5 IN (1, 2) THEN 'true' ELSE 'false' END,
    'signalResolved',  CASE WHEN g % 3 <> 0 THEN 'true' ELSE 'false' END,
    'admissionStatus', CASE WHEN g IN (4, 11) THEN 'insufficient_evidence'
                            WHEN g = 17 THEN 'wrong_owner'
                            ELSE 'sendable' END,
    'admissionReason', CASE WHEN g IN (4, 11) THEN 'no_proof_for_claim'
                            WHEN g = 17 THEN 'owner_mismatch'
                            ELSE 'evidence_sufficient' END,
    'evidenceLevel',   CASE WHEN g % 4 = 0 THEN 'weak' WHEN g % 4 = 1 THEN 'medium' ELSE 'strong' END,
    'ownerFit',        CASE WHEN g = 17 THEN 'mismatch' WHEN g % 6 = 0 THEN 'unknown' ELSE 'match' END,
    'capabilityFit',   CASE WHEN g % 7 = 0 THEN 'partial' ELSE 'match' END,
    'proofFit',        CASE WHEN g IN (4, 11) THEN 'none' WHEN g % 5 = 3 THEN 'adjacent' ELSE 'direct' END,
    -- The trend list compares the later half of the window with the earlier one and
    -- shows only codes that moved, so these two must not be evenly spread.
    'hardViolations',  CASE WHEN g IN (7, 15) THEN jsonb_build_array('missing_greeting_name')
                            WHEN g = 18 THEN jsonb_build_array('unrendered_merge_field')
                            ELSE '[]'::jsonb END,
    'softViolations',  CASE WHEN g % 4 = 1 THEN jsonb_build_array('missing_signoff')
                            WHEN g IN (13, 16, 19) THEN jsonb_build_array('stock_phrase')
                            ELSE '[]'::jsonb END
  ),
  now() - make_interval(hours => (20 - g) * 7),
  0.0041 + g * 0.0002
FROM generate_series(1, 20) g
ON CONFLICT (id) DO UPDATE
  SET metadata = EXCLUDED.metadata, created_at = EXCLUDED.created_at;

-- Seller feedback for the same window. Three of these were kept despite a blocking
-- admission status, which is the one number that says the policy is over-suppressing
-- and the reason `admissionGate` is still off.
INSERT INTO generation_feedback (id, tenant_id, user_id, feature, admission_status, evidence_level, action, edit_ratio, reason, created_at)
SELECT
  ('dddddddd-0000-0000-0007-' || lpad(g::text, 12, '0'))::uuid,
  'dddddddd-0000-0000-0000-000000000101',
  'dddddddd-0000-0000-0000-000000000201',
  CASE WHEN g % 5 = 0 THEN 'sequences' ELSE 'generate' END,
  CASE WHEN g IN (2, 6, 9) THEN 'insufficient_evidence' ELSE 'sendable' END,
  CASE WHEN g % 3 = 0 THEN 'strong' WHEN g % 3 = 1 THEN 'medium' ELSE 'weak' END,
  CASE WHEN g % 4 = 0 THEN 'accepted'
       WHEN g % 4 = 1 THEN 'edited'
       WHEN g % 4 = 2 THEN 'sent'
       ELSE 'discarded' END,
  CASE WHEN g % 4 = 1 THEN 0.18 + (g % 5) * 0.07 ELSE NULL END,
  CASE WHEN g % 4 = 3 THEN 'Opening claim was not supported by the signal.' ELSE NULL END,
  now() - make_interval(hours => (12 - g) * 11)
FROM generate_series(1, 12) g
ON CONFLICT (id) DO UPDATE
  SET action = EXCLUDED.action, created_at = EXCLUDED.created_at;
