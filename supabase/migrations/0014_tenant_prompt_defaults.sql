-- Tenant-owned prompt baseline (separate from active overrides in train_prompts)
CREATE TABLE tenant_prompt_defaults (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  prompt_key  text        NOT NULL,
  prompt_text text        NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, prompt_key)
);

ALTER TABLE tenant_prompt_defaults ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenants read own prompt defaults"
  ON tenant_prompt_defaults FOR SELECT
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);
