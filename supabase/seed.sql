-- Seed data for local development
-- Run: supabase db reset (applies migrations + seed)
-- NOTE: Auth users must be created via Supabase Auth — these are just the public.users rows.
-- After running seed, use supabase/scripts/create_dev_users.sh to create auth users.

-- Platform tenant (for super-admin)
INSERT INTO tenants (id, name, slug, plan, is_active, max_users, settings)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Platform',
  'platform',
  'enterprise',
  true,
  999,
  '{"features": {"generate": true, "research": true, "train": true}}'
) ON CONFLICT (id) DO NOTHING;

-- Demo tenant (Acme Corp)
INSERT INTO tenants (id, name, slug, plan, is_active, demo_expires_at, max_users, settings)
VALUES (
  '00000000-0000-0000-0000-000000000002',
  'Acme Corp',
  'acme',
  'demo',
  true,
  NOW() + INTERVAL '14 days',
  5,
  '{"features": {"generate": true, "research": true, "train": true}, "demoLimits": {"emailsPerDay": 3, "researchesPerDay": 5, "callsPerDay": 2, "tokensPerDay": 50000}}'
) ON CONFLICT (id) DO NOTHING;

-- To create the local super-admin after a reset, set LOCAL_ADMIN_EMAIL and
-- LOCAL_ADMIN_PASSWORD in the root .env.local, then run `npm run local:admin`.
