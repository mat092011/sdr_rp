-- Generate quality — Phase 6a: what the seller actually did with the output.
--
-- Everything measured so far is pre-production: admission decisions, validator
-- violations, evidence levels. None of it says whether a human found the email
-- usable. Strict buyer scores are a release filter, not evidence that an email
-- performs — the only signal that carries weight is a seller accepting it,
-- rewriting it, or throwing it away.
--
-- Edit distance matters more than acceptance alone: "accepted after rewriting
-- 80% of it" and "accepted as-is" are the same event otherwise, and they mean
-- opposite things about quality.
--
-- Append-only, like usage_events. A seller who accepts then discards has done
-- two things, and both are informative.

CREATE TABLE IF NOT EXISTS generation_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- What was generated. campaign_id is nullable because Generate works without
  -- a campaign; research_run_id/signal_id tie the outcome back to the evidence
  -- so reply rates can later be segmented by signal type and proof fit.
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  research_run_id uuid REFERENCES research_runs(id) ON DELETE SET NULL,
  signal_id text,
  capability_id uuid REFERENCES tenant_capabilities(id) ON DELETE SET NULL,
  proof_id uuid REFERENCES proof_units(id) ON DELETE SET NULL,

  feature text NOT NULL CHECK (feature IN ('generate', 'sequences')),
  framework text,

  -- The admission verdict this output was produced under, denormalised on
  -- purpose: it is the join key for "did suppressing weak evidence actually
  -- improve what sellers kept?", and usage_events cannot be joined per-output.
  admission_status text,
  evidence_level text,

  action text NOT NULL CHECK (action IN (
    'accepted',      -- used as written
    'edited',        -- used after changes; see edit_ratio
    'regenerated',   -- asked for another attempt
    'discarded',     -- thrown away
    'copied',        -- copied out of the app
    'sent'           -- actually sent (only knowable where the app sends)
  )),

  -- 0 = identical, 1 = completely rewritten. Null when not applicable.
  edit_ratio numeric CHECK (edit_ratio IS NULL OR (edit_ratio >= 0 AND edit_ratio <= 1)),
  -- Free-text reason, prompted on discard. The most useful field in the table
  -- and the one most likely to be empty, so nothing depends on it.
  reason text,

  created_at timestamptz NOT NULL DEFAULT now()
);

-- Dashboard reads: recent feedback for a tenant.
CREATE INDEX generation_feedback_tenant_created_idx
  ON generation_feedback (tenant_id, created_at DESC);

-- Segmenting outcomes by the evidence that produced them.
CREATE INDEX generation_feedback_admission_idx
  ON generation_feedback (tenant_id, admission_status, action);

ALTER TABLE generation_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tenant_scoped_generation_feedback"
  ON generation_feedback FOR ALL
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);
