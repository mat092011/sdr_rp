-- Tenant AI provider keys (encrypted at rest by gateway)
CREATE TABLE tenant_ai_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE UNIQUE,
  openai_key_enc text,
  gemini_key_enc text,
  anthropic_key_enc text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tenant_ai_keys ENABLE ROW LEVEL SECURITY;

-- Only readable by service role (gateway). No SELECT policy = no client access.
-- Tenant owner can see whether keys are set (not the values — gateway decrypts)
CREATE POLICY "ai_keys_owner_read" ON tenant_ai_keys
  FOR SELECT USING (
    tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid)
    AND (auth.jwt() ->> 'role') IN ('owner', 'admin')
  );
