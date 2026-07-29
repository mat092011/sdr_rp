-- Generate quality — Phase 4: reviewed product capabilities and atomic proof.
--
-- Two problems this fixes.
--
-- 1. `tenants.about` is a free-form marketing narrative that mixes audience,
--    positioning, claims, comparisons and metrics. It is currently injected
--    verbatim into both generation prompts, so the model picks the most
--    prominent phrase rather than the capability that fits the buyer's work —
--    and tenant marketing numbers can surface as if they were customer
--    outcomes. Useful as onboarding source material; unsafe as runtime truth.
--
-- 2. Social proof is a free-text box doing two jobs at once: establishing
--    credibility AND telling the model what the product does. That is why
--    removing proof degraded copy so sharply in testing — it was the only place
--    the mechanism was stated.
--
-- Capabilities state what the product does; proof states what happened in a
-- supported context. Separating them lets one be selected by workflow match and
-- the other be checked for scope, and lets proof be omitted without the model
-- losing track of the product.
--
-- Nothing here is populated automatically. Rows start as 'draft' and only
-- 'reviewed' rows are eligible at runtime, so an extraction pass over
-- tenants.about can propose capabilities without them reaching a buyer unread.

CREATE TABLE IF NOT EXISTS tenant_capabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  -- Who uses it and at what level. Used to check the recipient could plausibly
  -- be the user, not merely someone at the same company.
  supported_users text[] NOT NULL DEFAULT '{}',
  supported_seniorities text[] NOT NULL DEFAULT '{}',
  -- The join key to a signal's candidateWorkflows. Capability selection is a
  -- set intersection on this column, not a similarity judgement.
  supported_workflows text[] NOT NULL DEFAULT '{}',
  -- The mechanism, split so copy can state it without embellishing: what the
  -- user does, what the product does in response, what comes out.
  user_action text,
  system_action text,
  output text,
  -- Explicit boundaries. Present so a near-miss workflow can be refused with a
  -- reason instead of being bridged to to something the product cannot do.
  not_supported text[] NOT NULL DEFAULT '{}',
  -- Phrases a reviewer has cleared for buyer-facing use. Everything else in
  -- tenants.about stays internal.
  approved_phrases text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'archived')),
  -- Hash/version of the tenants.about text this was derived from, so a stale
  -- capability is detectable after the source narrative changes.
  source_context_version text,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Runtime lookup: reviewed capabilities for a tenant.
CREATE INDEX tenant_capabilities_tenant_status_idx
  ON tenant_capabilities (tenant_id, status);

-- Workflow matching is an array overlap, which needs GIN to stay cheap.
CREATE INDEX tenant_capabilities_workflows_idx
  ON tenant_capabilities USING GIN (supported_workflows);

ALTER TABLE tenant_capabilities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tenant_scoped_capabilities"
  ON tenant_capabilities FOR ALL
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);


CREATE TABLE IF NOT EXISTS proof_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  -- Atomic parts. Stored separately so a validator can confirm none of them
  -- were altered in the generated copy: the most damaging failure mode is a
  -- real outcome silently restated as a different one (ramp time -> revenue).
  actor text NOT NULL,
  context text,
  product_action text NOT NULL,
  outcome text NOT NULL,
  metric_value numeric,
  metric_unit text,
  source_type text NOT NULL DEFAULT 'tenant_supplied'
    CHECK (source_type IN ('tenant_supplied', 'customer_approved', 'public_source')),
  source_url text,
  verified boolean NOT NULL DEFAULT false,
  -- Which capabilities this proof may be used to support. Prevents a result
  -- from one workflow being attached to an unrelated claim.
  allowed_capability_ids uuid[] NOT NULL DEFAULT '{}',
  -- Comparability, used to grade fit rather than to gate outright.
  comparable_industries text[] NOT NULL DEFAULT '{}',
  comparable_company_sizes text[] NOT NULL DEFAULT '{}',
  -- Restatements a reviewer has explicitly forbidden for this proof.
  prohibited_transformations text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX proof_units_tenant_status_idx
  ON proof_units (tenant_id, status);

CREATE INDEX proof_units_capability_idx
  ON proof_units USING GIN (allowed_capability_ids);

ALTER TABLE proof_units ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tenant_scoped_proof_units"
  ON proof_units FOR ALL
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);
