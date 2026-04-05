-- Users table (linked to Supabase auth.users)
CREATE TABLE users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('owner', 'admin', 'user', 'superadmin')),
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_tenant_id ON users (tenant_id);
CREATE INDEX idx_users_email ON users (email);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Users can only see users in their own tenant
CREATE POLICY "users_tenant_isolation" ON users
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));

-- Users can update their own last_seen_at
CREATE POLICY "users_self_update" ON users
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());
