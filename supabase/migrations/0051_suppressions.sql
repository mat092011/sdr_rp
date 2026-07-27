-- Agent Creator — compliance: do-not-contact suppression list.
--
-- With direct-mailbox sending WE own CAN-SPAM/GDPR compliance (no vendor to
-- handle it). This is the permanent per-tenant suppression list: once a person
-- opts out (reply "unsubscribe", the one-click link, a bounce, or manual), they
-- must never be sent to or re-enrolled again. Keyed by the same lead_key the
-- lead_ledger uses (see lead-ledger.service computeLeadKey).

CREATE TABLE IF NOT EXISTS suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  lead_key text NOT NULL,
  reason text NOT NULL DEFAULT 'unsubscribe'
    CHECK (reason IN ('reply_unsubscribe', 'one_click', 'manual', 'bounce', 'unsubscribe')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, lead_key)
);

ALTER TABLE suppressions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "suppressions_tenant_read" ON suppressions
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
-- Writes go through the gateway service role only (bypasses RLS).

CREATE INDEX suppressions_tenant_idx ON suppressions (tenant_id, lead_key);
