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
