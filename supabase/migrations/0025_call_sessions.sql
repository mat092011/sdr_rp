-- Call sessions (in-progress call drafts — persisted live, per phrase, so an
-- unfinished call can be resumed with full context). One active draft per user.
CREATE TABLE call_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  call_type text NOT NULL,
  language text NOT NULL DEFAULT 'en',
  difficulty int NOT NULL DEFAULT 2,
  persona jsonb NOT NULL DEFAULT '{}',
  transcript jsonb NOT NULL DEFAULT '[]',
  warmth_score numeric(4,2) NOT NULL DEFAULT 5,
  turn_index int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',   -- 'active' | 'completed'
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- At most one active draft per user (resume target / upsert key).
CREATE UNIQUE INDEX idx_call_sessions_one_active ON call_sessions (user_id) WHERE status = 'active';
CREATE INDEX idx_call_sessions_user ON call_sessions (user_id, updated_at DESC);

ALTER TABLE call_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "call_sessions_tenant_read" ON call_sessions
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));

CREATE POLICY "call_sessions_user_insert" ON call_sessions
  FOR INSERT WITH CHECK (
    tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid)
    AND user_id = auth.uid()
  );

CREATE POLICY "call_sessions_user_update" ON call_sessions
  FOR UPDATE USING (
    tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid)
    AND user_id = auth.uid()
  );
