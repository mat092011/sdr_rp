-- Retire the vestigial 'confirmed' campaign status.
-- The model is now draft -> active -> completed: a campaign is 'active' as soon as
-- it has research or a completed chat brief. Lift any existing 'confirmed' rows.
UPDATE campaigns SET status = 'active' WHERE status = 'confirmed';

-- Backfill campaign_research.research_run_id for entries saved before the link
-- column existed, so "View full research" can deep-link to the full run. Match the
-- standalone run on (campaign_id, target_company), preferring the closest in time.
-- A correlated scalar subquery is used because UPDATE ... FROM cannot LATERAL-join
-- back onto its own target table.
UPDATE campaign_research cr
SET research_run_id = (
  SELECT r.id
  FROM research_runs r
  WHERE r.campaign_id = cr.campaign_id
    AND r.target_company = cr.target_company
  ORDER BY abs(extract(epoch FROM (r.created_at - cr.created_at)))
  LIMIT 1
)
WHERE cr.research_run_id IS NULL
  AND EXISTS (
    SELECT 1
    FROM research_runs r
    WHERE r.campaign_id = cr.campaign_id
      AND r.target_company = cr.target_company
  );
