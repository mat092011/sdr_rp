-- Call reports (saved post-call coaching results)
CREATE TABLE call_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  call_type text NOT NULL,
  language text NOT NULL DEFAULT 'en',
  transcript jsonb NOT NULL DEFAULT '[]',
  warmth_final numeric(4,2) NOT NULL DEFAULT 0,
  grade text,
  report jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_call_reports_tenant ON call_reports (tenant_id, created_at DESC);
CREATE INDEX idx_call_reports_user ON call_reports (user_id, created_at DESC);

ALTER TABLE call_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "call_reports_tenant_read" ON call_reports
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));

CREATE POLICY "call_reports_user_insert" ON call_reports
  FOR INSERT WITH CHECK (
    tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid)
    AND user_id = auth.uid()
  );
