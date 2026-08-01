-- Two small additions to the reviewed-context registries.
--
-- 1. account_notes — what we already know about a company.
--
--    Deliberately light. Not a CRM, no sync, no freshness engine: a place for a
--    seller to append the things that only exist in their head after a
--    conversation — a reply that landed, a case that fits this account, a fact
--    worth not re-researching. Matched on a canonical company name because
--    that is the only identifier available without a CRM integration.
--
-- 2. proof_units.best_fit / never_use_for — when a proof point applies, and who
--    it must never be shown to.
--
--    The comparability arrays grade fit arithmetically. They cannot express
--    "tech audiences only, do not force onto non-tech buyers", which is a
--    judgement a reviewer holds and the matcher cannot infer. Without it a
--    proof point that is strong in its own context gets stretched onto a buyer
--    it was never about.

CREATE TABLE IF NOT EXISTS account_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  -- As typed, for display.
  company text NOT NULL,
  -- Lowercased and stripped, for matching. Written by the gateway so the same
  -- company typed three ways still finds its own history.
  company_key text NOT NULL,
  -- 'fact'  — something true about this account, worth not re-researching
  -- 'reply' — how they responded, in their words
  -- 'case'  — a case or angle that fits this account specifically
  kind text NOT NULL DEFAULT 'fact'
    CHECK (kind IN ('fact', 'reply', 'case')),
  note text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The only read pattern: everything this tenant knows about one company.
CREATE INDEX account_notes_tenant_company_idx
  ON account_notes (tenant_id, company_key, created_at DESC);

ALTER TABLE proof_units
  ADD COLUMN IF NOT EXISTS best_fit text,
  ADD COLUMN IF NOT EXISTS never_use_for text[] NOT NULL DEFAULT '{}';
