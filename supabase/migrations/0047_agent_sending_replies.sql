-- Agent Creator — Phase 1d: sending + reply handling.
--
-- Deliverability (warm-up, rotation, bounce handling) is bought, not built —
-- the gateway drives content + sequencing and a vendor (Instantly/Smartlead-
-- class) sends. This migration adds the gateway-side send queue / sent log and
-- the inbound reply store. The vendor is behind a pluggable interface; the mock
-- adapter populates these tables with synthetic ids until real keys are wired.

-- One approval-pending state so an Email step held for human review (either
-- because the agent is approval_required, or the cannotDo gate forced review)
-- parks the lead without losing its place.
ALTER TABLE lead_sequence_state DROP CONSTRAINT IF EXISTS lead_sequence_state_status_check;
ALTER TABLE lead_sequence_state ADD CONSTRAINT lead_sequence_state_status_check
  CHECK (status IN (
    'active', 'waiting', 'blocked_research', 'paused_reply',
    'paused_approval', 'completed', 'exited'
  ));

-- ──────────────────────────────────────────────────────────────────────────
-- outbound_messages — send queue + sent log.
--   status: pending_review -> approved -> sent (or failed / suppressed)
--   review_reason / matched_topics record WHY a message was held (autonomy or a
--   cannotDo gate hit). provider_message_id is the vendor's id (mock: synthetic)
--   and is what inbound replies are matched back to.
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS outbound_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES campaign_leads(id) ON DELETE SET NULL,
  lead_key text,
  step_order int,
  email_number int,
  subject text,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'sent', 'failed', 'suppressed')),
  review_reason text,
  matched_topics jsonb NOT NULL DEFAULT '[]',
  provider text,
  provider_message_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

ALTER TABLE outbound_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "outbound_messages_tenant_read" ON outbound_messages
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
-- Writes go through the gateway service role only (bypasses RLS).

CREATE INDEX outbound_messages_agent_idx ON outbound_messages (tenant_id, agent_id, created_at DESC);
-- Approval inbox: messages still awaiting a human.
CREATE INDEX outbound_messages_pending_idx ON outbound_messages (tenant_id, status)
  WHERE status = 'pending_review';
-- Reply matching: find the outbound a vendor reply refers to.
CREATE INDEX outbound_messages_provider_msg_idx ON outbound_messages (provider, provider_message_id);

-- ──────────────────────────────────────────────────────────────────────────
-- reply_events — inbound replies, classified and routed.
--   Autonomous conversational reply DRAFTING is explicitly out of scope; this
--   detects, classifies, and routes to a human. handled records the action:
--   escalated | suppressed | rescheduled | ignored.
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS reply_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  lead_key text,
  outbound_message_id uuid REFERENCES outbound_messages(id) ON DELETE SET NULL,
  provider text,
  provider_message_id text,
  classification text
    CHECK (classification IN ('positive', 'objection', 'out_of_office', 'unsubscribe', 'unclear')),
  raw_text text,
  handled text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE reply_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reply_events_tenant_read" ON reply_events
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
-- Writes go through the gateway service role only (bypasses RLS).

CREATE INDEX reply_events_agent_idx ON reply_events (tenant_id, agent_id, created_at DESC);
