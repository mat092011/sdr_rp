-- Freshness date the research reflects (model-reported "asOf"). Nullable —
-- older runs and any reply that omits it stay NULL.
ALTER TABLE research_runs ADD COLUMN IF NOT EXISTS as_of date;
