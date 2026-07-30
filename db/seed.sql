-- Seed data for local self-hosted PostgreSQL development.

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
