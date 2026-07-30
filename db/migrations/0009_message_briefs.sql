-- Generate quality — DoD item 8: persist the approved brief behind each generation.
--
-- The evidence decision is currently assembled in memory and thrown away. Three
-- consequences, all of which have already cost time on this project:
--
--   1. "Regenerate" re-runs admission from scratch, so a second attempt can be
--      graded against different evidence than the first — the two outputs are not
--      comparable, which is exactly what made earlier eval runs hard to read.
--   2. A past generation cannot be reproduced. When a seller reports bad copy,
--      there is no record of what the model was actually told.
--   3. Prompt and model comparisons cannot be run on identical briefs, which the
--      spec requires before attributing a quality change to either.
--
-- Immutable by convention: a row records one approved decision. Changing the
-- evidence produces a new brief rather than an update, so `campaign_emails` and
-- `generation_feedback` can point at exactly what produced them.

CREATE TABLE IF NOT EXISTS message_briefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,

  -- The selected evidence, by reference. Nullable because a sendable case may
  -- legitimately have no signal, no capability or no proof.
  research_run_id uuid REFERENCES research_runs(id) ON DELETE SET NULL,
  signal_id text,
  capability_id uuid REFERENCES tenant_capabilities(id) ON DELETE SET NULL,
  proof_id uuid REFERENCES proof_units(id) ON DELETE SET NULL,

  feature text NOT NULL CHECK (feature IN ('generate', 'sequences')),
  framework text,

  -- The admission verdict, denormalised: the referenced rows can change or be
  -- deleted, and the verdict must stay readable as it was at generation time.
  admission_status text NOT NULL,
  evidence_level text,
  owner_fit text,
  capability_fit text,
  proof_fit text,
  allowed_sequence_length int,

  -- The exact text the model was given. This is the field that makes a
  -- generation reproducible; without it the references above only approximate
  -- what happened, since prompt text and campaign context also move.
  context_text text NOT NULL,
  -- Which prompt governed it, so a regression can be attributed.
  prompt_key text,
  model text,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX message_briefs_tenant_created_idx
  ON message_briefs (tenant_id, created_at DESC);

-- Segmenting outcomes by the evidence that produced them.
CREATE INDEX message_briefs_admission_idx
  ON message_briefs (tenant_id, admission_status);

-- No RLS: the database is localhost-only with a single role, so tenant
-- isolation is the gateway's job. Every read of this table must carry its own
-- `where('tenant_id', '=', tenantId)`.


-- Tie generated output back to the decision that produced it. Nullable: rows
-- predating this migration have no brief, and a failed generation has no email.
ALTER TABLE campaign_emails
  ADD COLUMN IF NOT EXISTS message_brief_id uuid REFERENCES message_briefs(id) ON DELETE SET NULL;

ALTER TABLE generation_feedback
  ADD COLUMN IF NOT EXISTS message_brief_id uuid REFERENCES message_briefs(id) ON DELETE SET NULL;

-- Picking an alternative is its own signal, distinct from accepting the primary:
-- it says the first attempt was not the best one available, which is exactly what
-- decides whether offering a choice earns its tokens.
ALTER TABLE generation_feedback
  DROP CONSTRAINT IF EXISTS generation_feedback_action_check;

ALTER TABLE generation_feedback
  ADD CONSTRAINT generation_feedback_action_check CHECK (action IN (
    'accepted',
    'edited',
    'regenerated',
    'discarded',
    'copied',
    'sent',
    'alternative_selected'
  ));

-- Which alternative was chosen (1-based; 0 or null = the primary).
ALTER TABLE generation_feedback
  ADD COLUMN IF NOT EXISTS variant_index int;
