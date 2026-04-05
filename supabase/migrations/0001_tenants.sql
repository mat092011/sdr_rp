-- Tenants table
CREATE TABLE tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  plan text NOT NULL DEFAULT 'demo' CHECK (plan IN ('demo', 'starter', 'pro', 'enterprise')),
  is_active boolean NOT NULL DEFAULT true,
  demo_expires_at timestamptz,
  max_users int NOT NULL DEFAULT 5,
  ai_provider text NOT NULL DEFAULT 'openai' CHECK (ai_provider IN ('openai', 'gemini', 'anthropic')),
  settings jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;

-- Users can only see their own tenant (gateway uses service role for admin ops)
CREATE POLICY "tenant_self_read" ON tenants
  FOR SELECT USING (id = ((auth.jwt() ->> 'tenant_id')::uuid));
