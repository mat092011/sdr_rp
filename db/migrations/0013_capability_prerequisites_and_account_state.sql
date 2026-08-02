-- Two additions from the 2026-08-01 audit of the historical Walls.io corpus.
--
-- 1. Capability prerequisites.
--
--    That workflow's biggest structural advantage was resolving product fit
--    before drafting: a capability needing three months of runway was dropped
--    when the event was six weeks out, and the other one was pitched instead.
--    `not_supported` cannot express that — it is prose the model is asked to
--    obey, not a condition anything evaluates.
--
--    These are deliberately generic. Not "events" or "runway": a lead time
--    measured against whatever date the signal carries, and whether the claim
--    is honest without proof behind it. Both apply to any product.
--
--    They act on SELECTION, never on gating. A capability that fails its
--    prerequisite drops out of the candidate set so a different one is chosen,
--    and the seller is told which was skipped and why. Nothing stops writing.
--
-- 2. Account keys on message_briefs.
--
--    The same corpus staggered contacts, held redundant ones and stopped an
--    account on reply. Most of that needs a CRM, but not all: we already record
--    every generation, so "this is the third draft for this company this week,
--    and a colleague already used the ramp angle" is answerable from our own
--    writes. campaign_emails only exists when a campaign does; message_briefs
--    is written for every generation, so the account key belongs here.

ALTER TABLE tenant_capabilities
  -- Days that must remain before the signal's eventDate for this capability to
  -- be honest. NULL means timing is irrelevant to it, which is the common case.
  ADD COLUMN IF NOT EXISTS requires_lead_time_days integer,
  -- When true, this capability makes a claim that needs a customer result
  -- behind it; without admitted proof, prefer a capability that stands alone.
  ADD COLUMN IF NOT EXISTS requires_proof boolean NOT NULL DEFAULT false;

ALTER TABLE message_briefs
  ADD COLUMN IF NOT EXISTS prospect_company text,
  -- Canonical form, written by the gateway (companyKey) so "Acme, Inc." and
  -- "acme inc" resolve to the same account history.
  ADD COLUMN IF NOT EXISTS prospect_company_key text,
  ADD COLUMN IF NOT EXISTS prospect_title text;

-- The only read pattern: what this tenant has recently written to one account.
CREATE INDEX IF NOT EXISTS message_briefs_account_idx
  ON message_briefs (tenant_id, prospect_company_key, created_at DESC);
