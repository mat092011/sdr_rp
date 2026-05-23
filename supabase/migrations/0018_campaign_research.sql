-- Persist research results as a campaign asset. Each campaign has at most one
-- primary research (the latest one); previous entries are kept as history.
CREATE TABLE IF NOT EXISTS campaign_research (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  target_company text NOT NULL,
  prospect_url text,
  overview text,
  signals jsonb NOT NULL DEFAULT '[]',
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX campaign_research_primary_uniq
  ON campaign_research (campaign_id)
  WHERE is_primary = true;

CREATE INDEX campaign_research_campaign_idx
  ON campaign_research (campaign_id, created_at DESC);

ALTER TABLE campaign_research ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_campaign_research"
  ON campaign_research FOR ALL
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);

-- The unused 'research_data' and 'research_triggered_at' columns from 0013 are
-- superseded by this table.
ALTER TABLE campaigns DROP COLUMN IF EXISTS research_data;
ALTER TABLE campaigns DROP COLUMN IF EXISTS research_triggered_at;
