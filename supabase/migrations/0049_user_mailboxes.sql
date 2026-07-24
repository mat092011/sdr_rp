-- Agent Creator — Phase 1 completion: connected sending mailboxes.
--
-- Agents send from the rep's OWN mailbox (SMTP) and replies are read back via
-- IMAP — not a cold-outbound vendor. One mailbox per user (per-user scope). The
-- app-specific password is encrypted at rest (encryption.ts, same as Apollo/AI
-- credentials). Generic SMTP/IMAP so it works for Zoho and any host.

CREATE TABLE IF NOT EXISTS user_mailboxes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_email text NOT NULL,
  from_name text,
  smtp_host text NOT NULL,
  smtp_port int NOT NULL DEFAULT 465,
  smtp_secure boolean NOT NULL DEFAULT true,
  imap_host text NOT NULL,
  imap_port int NOT NULL DEFAULT 993,
  auth_user text NOT NULL,          -- usually equals from_email
  secret_enc text NOT NULL,         -- app-specific password, encrypted
  last_seen_uid bigint,             -- IMAP poll cursor (highest UID processed)
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

ALTER TABLE user_mailboxes ENABLE ROW LEVEL SECURITY;

-- A user may read their own mailbox row (never the encrypted secret via the
-- client — reads for send/poll go through the gateway service role).
CREATE POLICY "user_mailboxes_own_read" ON user_mailboxes
  FOR SELECT USING (
    tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid)
    AND user_id = auth.uid()
  );
-- Writes go through the gateway service role only (bypasses RLS).

CREATE INDEX user_mailboxes_tenant_idx ON user_mailboxes (tenant_id);
