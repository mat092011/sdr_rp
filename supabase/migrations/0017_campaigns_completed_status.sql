-- Add 'completed' to the campaigns.status enum.
-- The inline constraint from 0013 was created without an explicit name; default is
-- "campaigns_status_check". Use IF EXISTS so this re-runs cleanly.
ALTER TABLE campaigns
  DROP CONSTRAINT IF EXISTS campaigns_status_check;

ALTER TABLE campaigns
  ADD CONSTRAINT campaigns_status_check
  CHECK (status IN ('draft', 'confirmed', 'active', 'completed'));
