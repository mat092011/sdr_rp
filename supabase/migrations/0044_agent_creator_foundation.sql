-- Agent Creator — Phase 1a foundation (data layer only).
--
-- Consolidates Campaign/Research/Generate/Sequences into a single "Agent"
-- concept. An Agent EXTENDS the existing Campaign Card (the `campaigns` table),
-- so this migration adds agent columns rather than creating a parallel entity.
--
-- Scope of 1a: schema + enforcement primitives only. The sequence-step engine,
-- sending, reply handling and the frontend surface land in later phases; the
-- interfaces they build on are created here.

-- ──────────────────────────────────────────────────────────────────────────
-- 1. Segment types (global reference data)
--    Opinionated, signal-based categories only — NOT generic title/geo/role
--    templates. Global config, read-through the gateway (service role); a
--    permissive read policy is added so any future direct client read is safe.
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS segment_types (
  key text PRIMARY KEY,
  label text NOT NULL,
  description text,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

ALTER TABLE segment_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "segment_types_read_all" ON segment_types
  FOR SELECT USING (true);
-- Writes go through the gateway service role only (bypasses RLS).

INSERT INTO segment_types (key, label, description, sort_order) VALUES
  ('website_visitors',            'Website visitors',                    'People who visited the site but did not convert.',            10),
  ('inbound_leads',               'Inbound leads',                       'Leads that raised their hand (form fill, demo request).',     20),
  ('abandoned_trials',            'Abandoned trials',                    'Signed up for a trial then went inactive.',                   30),
  ('event_leads',                 'Event leads',                         'Contacts captured at an event, webinar or conference.',       40),
  ('former_customers_job_change', 'Former customers who changed jobs',   'Past champions now at a new company.',                        50),
  ('current_customers_expansion', 'Current customers (expansion)',       'Existing accounts to expand into.',                           60),
  ('never_followed_up',           'Leads never followed up with',        'Leads that entered the system but were never worked.',        70),
  ('sponsors',                    'Lapsed / current sponsors',           'Sponsor relationships to renew or reactivate.',               80),
  ('previous_attendees',          'Previous attendees',                  'People who attended a prior event or program.',               90)
ON CONFLICT (key) DO NOTHING;

-- ──────────────────────────────────────────────────────────────────────────
-- 2. Agent fields on the Campaign Card (`campaigns`)
--
--    can_do / cannot_do          : explicit boundary lists (jsonb arrays of
--                                   structured rules). cannot_do is ENFORCED —
--                                   the Phase 1c pre-send gate force-routes any
--                                   matching content to human review regardless
--                                   of send_autonomy. Stored here so the gate
--                                   and the config UI share one source.
--    send_autonomy               : new agents ALWAYS start approval_required.
--    graduation_criteria         : user-defined thresholds (min_send_count,
--                                   min_positive_reply_rate, min_days_active);
--                                   system tracks against them and surfaces
--                                   eligibility, the user still flips to auto.
--    segment_type / segment_size : one segment per agent; 100–500 lead cap
--                                   enforced at the schema level.
-- ──────────────────────────────────────────────────────────────────────────

ALTER TABLE campaigns
  ADD COLUMN IF NOT EXISTS can_do jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS cannot_do jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS send_autonomy text NOT NULL DEFAULT 'approval_required'
    CHECK (send_autonomy IN ('approval_required', 'auto')),
  ADD COLUMN IF NOT EXISTS graduation_criteria jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS segment_type text REFERENCES segment_types(key),
  ADD COLUMN IF NOT EXISTS segment_size int
    CHECK (segment_size IS NULL OR (segment_size BETWEEN 100 AND 500));

-- ──────────────────────────────────────────────────────────────────────────
-- 3. Lead ledger (cross-agent collision guardrail + CRM-sync seed)
--
--    There is no cross-agent person identity today: campaign_leads is
--    per-campaign and has no email column. The ledger holds ONE authoritative
--    row per (tenant, lead_key) — a person identity computed by the gateway
--    (see lead-ledger.service.ts computeLeadKey). It is the single source of
--    truth for "which agent currently owns this person" plus the cooldown
--    window after they exit a sequence.
--
--    Enforcement is at the data layer via claim_lead()/release_lead() below —
--    atomic INSERT ... ON CONFLICT, not app-side check-then-write.
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS lead_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  lead_key text NOT NULL,
  active_agent_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  cooldown_until timestamptz,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_exited_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, lead_key)
);

ALTER TABLE lead_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lead_ledger_tenant_read" ON lead_ledger
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
-- Writes go through the gateway service role only (bypasses RLS).

CREATE INDEX lead_ledger_tenant_active_idx ON lead_ledger (tenant_id, active_agent_id);

-- Claim a person for an agent. Succeeds only if the person is not currently
-- active in another agent AND not inside a cooldown window. Returns the ledger
-- row on success, or NO ROW when the claim is blocked (collision / cooldown).
CREATE OR REPLACE FUNCTION claim_lead(p_tenant uuid, p_agent uuid, p_lead_key text)
RETURNS lead_ledger
LANGUAGE plpgsql
AS $$
DECLARE
  r lead_ledger;
BEGIN
  INSERT INTO lead_ledger (tenant_id, lead_key, active_agent_id)
  VALUES (p_tenant, p_lead_key, p_agent)
  ON CONFLICT (tenant_id, lead_key) DO UPDATE
    SET active_agent_id = p_agent,
        updated_at = now()
    WHERE lead_ledger.active_agent_id IS NULL
      AND (lead_ledger.cooldown_until IS NULL OR lead_ledger.cooldown_until <= now())
  RETURNING * INTO r;

  RETURN r; -- NULL when the ON CONFLICT predicate rejected the update
END;
$$;

-- Release a person from their current agent and start the cooldown window.
CREATE OR REPLACE FUNCTION release_lead(p_tenant uuid, p_lead_key text, p_cooldown_days int DEFAULT 14)
RETURNS lead_ledger
LANGUAGE plpgsql
AS $$
DECLARE
  r lead_ledger;
BEGIN
  UPDATE lead_ledger
    SET active_agent_id = NULL,
        last_exited_at = now(),
        cooldown_until = now() + make_interval(days => GREATEST(p_cooldown_days, 0)),
        updated_at = now()
    WHERE tenant_id = p_tenant AND lead_key = p_lead_key
  RETURNING * INTO r;

  RETURN r;
END;
$$;

-- ──────────────────────────────────────────────────────────────────────────
-- 4. Agent activity log (append-only; CRM-sync seed)
--
--    Every material agent action (sends, replies, research runs, lead
--    lock/cooldown transitions, autonomy changes, QA samples) is written here
--    from day one, in ONE structured place, so a later CRM-sync layer is a
--    connector rather than a redesign. Append-only by convention (like
--    usage_events) — never UPDATE/DELETE.
--
--    activity_type is intentionally free text (validated by a TS union in
--    activity-log.service.ts). A CHECK constraint here would silently drop
--    unknown types as new phases add them — the exact bug documented in
--    migration 0027 for usage_events.
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS agent_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  agent_id uuid REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_key text,
  lead_id uuid REFERENCES campaign_leads(id) ON DELETE SET NULL,
  actor text NOT NULL DEFAULT 'system' CHECK (actor IN ('system', 'user')),
  activity_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE agent_activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "agent_activity_log_tenant_read" ON agent_activity_log
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
-- Inserts go through the gateway service role only (bypasses RLS).

CREATE INDEX agent_activity_log_agent_idx ON agent_activity_log (tenant_id, agent_id, created_at DESC);
CREATE INDEX agent_activity_log_lead_idx ON agent_activity_log (tenant_id, lead_key);
