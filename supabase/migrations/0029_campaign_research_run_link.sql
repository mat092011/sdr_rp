-- Link a campaign_research snapshot back to the full research_runs row it came from,
-- so the campaign panel can deep-link to the complete research (sources, angle, all signals).
ALTER TABLE campaign_research
  ADD COLUMN IF NOT EXISTS research_run_id uuid REFERENCES research_runs(id) ON DELETE SET NULL;
