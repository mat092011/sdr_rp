-- Persist emails generated inside a campaign as historical assets.
-- Standalone /generate calls (no campaignId) remain ephemeral by design.
CREATE TABLE IF NOT EXISTS campaign_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  prospect_name text,
  prospect_title text,
  prospect_company text,
  framework text,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX campaign_emails_campaign_idx
  ON campaign_emails (campaign_id, created_at DESC);

ALTER TABLE campaign_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_campaign_emails"
  ON campaign_emails FOR ALL
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);
