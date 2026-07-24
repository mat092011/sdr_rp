-- Agent Creator — Phase 1b: sequence engine (schema).
--
-- Adds the visual step-and-branch builder's persistence and per-lead execution
-- state. Steps belong to an Agent (the campaigns row extended in 0044). Actual
-- sending and reply handling arrive in Phase 1d; the Email step drafts + routes
-- to approval here, it does not send.

-- ──────────────────────────────────────────────────────────────────────────
-- 1. sequence_steps — ordered, branchable steps for one Agent.
--
--    step_order is the stable position branch targets point at (UNIQUE per
--    agent). config is per-type:
--      research : { forceRefreshDays?: int }
--      email    : { emailNumber: 1..5 }        -- which email of the ported
--                                                 5-email sequence this step emits
--      call     : { callType?: text, teleprompterRef: null }  -- ref is a
--                                                 Phase-2 stub; Call steps are
--                                                 always human-required (engine-enforced)
--      wait     : { delayDays: int }
--      branch   : { conditions: [{ signal, targetStepOrder }], defaultTargetStepOrder? }
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sequence_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  step_order int NOT NULL,
  step_type text NOT NULL CHECK (step_type IN ('research', 'email', 'call', 'wait', 'branch')),
  config jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agent_id, step_order)
);

ALTER TABLE sequence_steps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sequence_steps_tenant_read" ON sequence_steps
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
-- Writes go through the gateway service role only (bypasses RLS).

CREATE INDEX sequence_steps_agent_idx ON sequence_steps (agent_id, step_order);

-- ──────────────────────────────────────────────────────────────────────────
-- 2. lead_sequence_state — one execution pointer per (agent, lead).
--
--    The lead_ledger (0044) guarantees a person is active in at most one agent,
--    so there is effectively one active state per person per tenant. status:
--      active           : ready to execute current_step_order
--      waiting          : inside a wait/delay (next_run_at set)
--      blocked_research : a Research step is running (progression blocked)
--      paused_reply     : a positive/objection reply escalated to a human (1d)
--      completed        : reached the end of the sequence
--      exited           : removed / unsubscribed / hard-stopped
--
--    last_research_run_id grounds Email-step content in the most recent research
--    for that lead (spec: "grounded in the most recent Research output").
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS lead_sequence_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES campaign_leads(id) ON DELETE CASCADE,
  lead_key text NOT NULL,
  current_step_order int,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'waiting', 'blocked_research', 'paused_reply', 'completed', 'exited')),
  next_run_at timestamptz,
  pause_reason text,
  last_research_run_id uuid REFERENCES research_runs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agent_id, lead_id)
);

ALTER TABLE lead_sequence_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lead_sequence_state_tenant_read" ON lead_sequence_state
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
-- Writes go through the gateway service role only (bypasses RLS).

-- Scheduler lookup: due leads (waiting past next_run_at, or active) per tenant.
CREATE INDEX lead_sequence_state_due_idx
  ON lead_sequence_state (tenant_id, status, next_run_at);
CREATE INDEX lead_sequence_state_agent_idx
  ON lead_sequence_state (agent_id, status);
