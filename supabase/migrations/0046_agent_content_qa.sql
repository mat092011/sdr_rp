-- Agent Creator — Phase 1c: content QA sampling.
--
-- Ongoing drift monitoring for sends made under 'auto' autonomy (approval-gated
-- sends are implicitly reviewed). A spot-check sample of sent content is scored
-- 1-5; anything below threshold flags the agent for review. This is a MONITOR,
-- not a gate — it never blocks or delays a send, it surfaces drift after the
-- fact. The cannotDo pre-send gate and autonomy graduation in 1c need no schema
-- (they operate on campaigns.cannot_do / send_autonomy / graduation_criteria,
-- added in 0044).

CREATE TABLE IF NOT EXISTS content_qa_samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  -- The sent artifact under review. campaign_emails is the draft/send store;
  -- SET NULL so a purged email doesn't erase the QA record.
  email_id uuid REFERENCES campaign_emails(id) ON DELETE SET NULL,
  lead_key text,
  score int CHECK (score IS NULL OR (score BETWEEN 1 AND 5)),
  threshold int NOT NULL DEFAULT 3,
  flagged boolean NOT NULL DEFAULT false,
  notes text,
  sampled_at timestamptz NOT NULL DEFAULT now(),
  scored_at timestamptz
);

ALTER TABLE content_qa_samples ENABLE ROW LEVEL SECURITY;

CREATE POLICY "content_qa_samples_tenant_read" ON content_qa_samples
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
-- Writes go through the gateway service role only (bypasses RLS).

-- Open (unscored) samples and per-agent flag review.
CREATE INDEX content_qa_samples_agent_idx ON content_qa_samples (tenant_id, agent_id, sampled_at DESC);
CREATE INDEX content_qa_samples_flagged_idx ON content_qa_samples (tenant_id, flagged) WHERE flagged;
