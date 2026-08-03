-- Support the generate-quality dashboard's own access pattern.
--
-- The route aggregates in Postgres now rather than pulling 5,000 rows into the
-- gateway, and by default it runs across all tenants: `feature IN
-- ('generate','sequences') AND created_at >= $1`, with `tenant_id` only when a
-- super-admin narrows to one.
--
-- Both existing indexes lead with tenant_id (`(tenant_id, created_at DESC)` and
-- `(tenant_id, event_type, created_at DESC)`), so neither can serve the
-- all-tenants case — it degrades to a sequential scan of an append-only table.
--
-- Partial rather than a plain (feature, created_at): generation events are a
-- small slice of usage_events, and the predicate is a constant of the query.

CREATE INDEX IF NOT EXISTS usage_events_generate_quality_idx
  ON usage_events (created_at DESC)
  WHERE feature IN ('generate', 'sequences');

-- The feedback half of the same dashboard, filtered on created_at with an
-- optional tenant narrowing.
CREATE INDEX IF NOT EXISTS generation_feedback_created_idx
  ON generation_feedback (created_at DESC);
