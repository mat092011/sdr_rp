-- Problem reports submitted by users from anywhere in the app, with an optional
-- silently-captured screenshot. Read/deleted only by super-admins (via gateway
-- service role). Screenshots live in a private storage bucket; see service layer.
CREATE TABLE problem_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('technical', 'ai_behavior', 'visual', 'language')),
  description text NOT NULL,
  screenshot_path text,          -- object key in the 'problem-screenshots' bucket; null if capture failed
  page_url text,
  metadata jsonb,                -- { viewport, locale, role, userAgent }
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_problem_reports_created ON problem_reports (created_at DESC);
CREATE INDEX idx_problem_reports_tenant ON problem_reports (tenant_id, created_at DESC);

ALTER TABLE problem_reports ENABLE ROW LEVEL SECURITY;

-- Defense-in-depth. The gateway uses the service role (bypasses RLS), but these
-- policies guard against any direct anon/authenticated access.
CREATE POLICY "problem_reports_user_insert" ON problem_reports
  FOR INSERT WITH CHECK (
    tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid)
    AND user_id = auth.uid()
  );

CREATE POLICY "problem_reports_superadmin_read" ON problem_reports
  FOR SELECT USING (auth.jwt() ->> 'role' = 'superadmin');

-- Private bucket for screenshots. Reads happen via short-lived signed URLs
-- generated server-side with the service role; no public access.
INSERT INTO storage.buckets (id, name, public)
  VALUES ('problem-screenshots', 'problem-screenshots', false)
  ON CONFLICT (id) DO NOTHING;
