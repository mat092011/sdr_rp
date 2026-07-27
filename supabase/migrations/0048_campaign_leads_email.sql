-- Agent Creator — Phase 1 completion: lead email.
--
-- campaign_leads had no email column (Apollo MVP imported no email/phone). A
-- direct-mailbox sender (SMTP) needs a recipient address, and email is a
-- stronger cross-agent identity than name+company. Nullable — populated when an
-- Apollo email reveal (or manual entry) provides one.

ALTER TABLE campaign_leads ADD COLUMN IF NOT EXISTS email text;

-- Helps dedup / lookup leads by email within a tenant.
CREATE INDEX IF NOT EXISTS campaign_leads_tenant_email_idx
  ON campaign_leads (tenant_id, lower(email))
  WHERE email IS NOT NULL;
