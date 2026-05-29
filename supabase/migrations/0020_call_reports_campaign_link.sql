-- Link call reports back to the campaign they were made within.
-- Nullable FK because standalone (non-campaign) training calls remain supported.
ALTER TABLE call_reports
  ADD COLUMN campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL;

CREATE INDEX idx_call_reports_campaign
  ON call_reports (campaign_id, created_at DESC)
  WHERE campaign_id IS NOT NULL;
