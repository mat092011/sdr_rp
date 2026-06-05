-- Campaign close metadata: outcome + comment captured when a user closes a campaign.
-- (status='completed' is already permitted by 0017; user notes live in the context jsonb.)
ALTER TABLE campaigns
  ADD COLUMN IF NOT EXISTS outcome text CHECK (outcome IN ('successful', 'failed'));

ALTER TABLE campaigns
  ADD COLUMN IF NOT EXISTS close_comment text;

ALTER TABLE campaigns
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;
