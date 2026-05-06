CREATE TABLE IF NOT EXISTS campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'New Campaign',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'confirmed', 'active')),
  goal text,
  context jsonb NOT NULL DEFAULT '{}',
  chat_history jsonb NOT NULL DEFAULT '[]',
  summary text,
  confirmed_at timestamptz,
  research_data jsonb,
  research_triggered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_campaigns"
  ON campaigns FOR ALL
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);

CREATE INDEX campaigns_tenant_id_idx ON campaigns(tenant_id);
CREATE INDEX campaigns_user_id_idx ON campaigns(user_id);
