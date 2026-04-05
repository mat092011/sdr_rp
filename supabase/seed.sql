-- Seed data for local development
-- Run: supabase db reset (applies migrations + seed)
-- NOTE: Auth users must be created via Supabase Auth — these are just the public.users rows.
-- After running seed, use supabase/scripts/create_dev_users.sh to create auth users.

-- Platform tenant (for super-admin)
INSERT INTO tenants (id, name, slug, plan, is_active, max_users, ai_provider, settings)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Platform',
  'platform',
  'enterprise',
  true,
  999,
  'openai',
  '{"features": {"generate": true, "research": true, "train": true}}'
) ON CONFLICT (id) DO NOTHING;

-- Demo tenant (Acme Corp)
INSERT INTO tenants (id, name, slug, plan, is_active, demo_expires_at, max_users, ai_provider, settings)
VALUES (
  '00000000-0000-0000-0000-000000000002',
  'Acme Corp',
  'acme',
  'demo',
  true,
  NOW() + INTERVAL '14 days',
  5,
  'openai',
  '{"features": {"generate": true, "research": true, "train": true}, "demoLimits": {"emailsPerDay": 3, "researchesPerDay": 5, "callsPerDay": 2, "tokensPerDay": 50000}}'
) ON CONFLICT (id) DO NOTHING;

-- NOTE: To create the actual auth users and link them to these tenants,
-- use the Supabase dashboard or run the create_dev_users.sh script.
-- The public.users rows will be created by the gateway when users are invited.
