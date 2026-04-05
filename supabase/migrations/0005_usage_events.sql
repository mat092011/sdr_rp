-- Usage events (append-only audit log — never UPDATE or DELETE)
CREATE TABLE usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (
    event_type IN (
      'email_generated', 'signal_researched',
      'call_started', 'call_turn', 'call_completed',
      'transcription', 'tts_generated'
    )
  ),
  feature text NOT NULL CHECK (feature IN ('generate', 'research', 'train')),
  tokens_in int NOT NULL DEFAULT 0,
  tokens_out int NOT NULL DEFAULT 0,
  ai_provider text,
  ai_model text,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Primary read patterns
CREATE INDEX idx_usage_events_tenant_date ON usage_events (tenant_id, created_at DESC);
CREATE INDEX idx_usage_events_tenant_type ON usage_events (tenant_id, event_type, created_at DESC);
CREATE INDEX idx_usage_events_user ON usage_events (user_id, created_at DESC);

ALTER TABLE usage_events ENABLE ROW LEVEL SECURITY;

-- Users can read their own tenant's events
CREATE POLICY "usage_events_tenant_read" ON usage_events
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));

-- Only service role (gateway) can insert
-- No INSERT policy = only service_role can insert (bypasses RLS)
