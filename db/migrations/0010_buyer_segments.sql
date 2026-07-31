-- Generate quality — Phase 6: reviewed buyer knowledge, and the end of tenants.about.
--
-- The registry in 0006 answered "what can we truthfully say about the product".
-- Nothing answers "what does this buyer's week actually look like", so the
-- writer got that from two places, both bad:
--
--   1. A seniority ladder hardcoded in the shared prompt — the same theory of
--      what a VP cares about for every tenant. It produces exactly the copy
--      testing rejected: "may be on your agenda", "the rollout decision".
--   2. `tenants.about`, injected whenever no capability matched. The marketing
--      narrative is the only product description in context, so the model picks
--      a capability out of it. Six of seven hard failures in the 2026-08-01 run
--      were the model selling "outbound message creation" out of that text, and
--      the banned phrases the prompts list ("blank AI canvas", "senior-quality")
--      are banned *because* they live there.
--
-- This table is the buyer-side twin of tenant_capabilities, and it is what lets
-- `tenants.about` stop reaching the model at all.
--
-- Two things make it a registry rather than another free-text box:
--
--   * Atomic fields. A single "buyer pain" textarea attracts prose, and prose is
--     where positioning re-enters. The moment, the consequence and the metric
--     are separate because they are separately checkable.
--   * Provenance. Removing tenants.about because it is unfalsifiable marketing,
--     then filling this from imagination, rebuilds the same trap with a better
--     schema — and persona fiction is easier to write convincingly than product
--     fiction. A row states where it came from, and an unvalidated row is
--     rendered as a conditional the buyer can deny, never as an assertion.
--
-- Selection is deterministic, like capability selection: the recipient's title
-- resolves to (function, seniority) with the same code the admission policy
-- uses, and the matched segment names the capabilities that serve it. That is
-- the path that works when there is no research signal at all — the case that
-- previously fell through to marketing copy.

CREATE TABLE IF NOT EXISTS buyer_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,

  -- ── Who this is ────────────────────────────────────────────────────────────
  -- Matched with functionsOf()/seniorityOf() from admission.service.ts, so a
  -- title resolves the same way here as it does for owner fit. One dialect.
  buyer_function text NOT NULL,
  -- 'ic' | 'manager' | 'director' | 'vp' | 'c_level'. Text, not an enum: the
  -- ladder is a heuristic and an unexpected value should fail to match rather
  -- than fail to insert.
  seniority text NOT NULL,
  -- 'new_in_seat' | 'established' | 'tenured' | 'any'. Orthogonal to seniority
  -- and often the stronger signal: a VP six weeks in has different problems
  -- from a VP of five years, and is far more reachable.
  experience text NOT NULL DEFAULT 'any',

  -- ── What goes wrong, in their week ─────────────────────────────────────────
  -- The observable scene, not the problem noun. "Ramp is slow" is a category;
  -- "the Thursday pipeline review where a new rep's deal has no next step and
  -- you cannot tell if it is coaching or a bad lead" is recognition. With no
  -- customer proof to cite, recognition is the only credibility the email has.
  moment text,
  -- What it costs them if it keeps happening.
  consequence text,
  -- What they are measured on. Bounds which consequence is worth naming.
  owned_metric text,
  -- How they cope today: a spreadsheet, a manager doing it by hand, a
  -- competitor, or living with it. Copy that ignores the workaround reads naive
  -- and invites "we already have this".
  current_workaround text,

  -- ── Language ───────────────────────────────────────────────────────────────
  -- Their words for the problem. approved_phrases on a capability covers how we
  -- describe the product; this covers how they describe the trouble.
  their_words text[] NOT NULL DEFAULT '{}',
  -- Category language that marks the sender as an outsider.
  never_call_it text[] NOT NULL DEFAULT '{}',

  -- ── Timing and boundaries ──────────────────────────────────────────────────
  -- When this reaches the top of their list — budget cycle, headcount planning,
  -- post-reorg. An evidence-safe why-now for the case with no research signal,
  -- which previously had no honest timing at all and invented an event instead.
  urgent_when text,
  -- The anti-persona: the buyer-side twin of not_supported. Without it every
  -- title near the segment gets the same problem asserted at it, which is the
  -- failure this whole effort keeps circling.
  not_a_fit_when text[] NOT NULL DEFAULT '{}',
  -- Research signal `type` values that make this acute. Same enum the research
  -- parser emits, so a signal can raise a segment's relevance by lookup.
  trigger_signal_types text[] NOT NULL DEFAULT '{}',
  -- The join that makes selection deterministic without a signal:
  -- title -> segment -> capability.
  capability_ids uuid[] NOT NULL DEFAULT '{}',

  -- ── Provenance ─────────────────────────────────────────────────────────────
  -- 'observed'            — seen in real customer conversations
  -- 'operator_experience' — the team has held this role
  -- 'hypothesis'          — believed, not yet checked
  -- Only 'observed' may be stated as fact in copy. The rest are rendered as
  -- conditionals the recipient can deny, which is what stops a confident
  -- fabrication about someone's job.
  provenance text NOT NULL DEFAULT 'hypothesis',
  evidence_note text,

  -- Same shape as tenant_capabilities: text + CHECK, not an enum type, so a new
  -- state is a migration rather than an ALTER TYPE.
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewed', 'archived')),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Runtime reads are always (tenant, reviewed) then matched in memory: the row
-- count per tenant is small and the matching is a heuristic, not a predicate.
CREATE INDEX buyer_segments_tenant_status_idx
  ON buyer_segments (tenant_id, status);

-- Segment lookup by role, the hot path when no signal was supplied.
CREATE INDEX buyer_segments_role_idx
  ON buyer_segments (tenant_id, buyer_function, seniority);
