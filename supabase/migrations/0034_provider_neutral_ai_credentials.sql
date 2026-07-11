-- Provider-neutral AI credentials. Routing remains gateway environment config.
CREATE TABLE tenant_ai_provider_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('openai', 'openai-compatible')),
  api_key_enc text NOT NULL,
  base_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, provider),
  CHECK ((provider = 'openai-compatible' AND base_url IS NOT NULL) OR (provider = 'openai' AND base_url IS NULL))
);

ALTER TABLE tenant_ai_provider_credentials ENABLE ROW LEVEL SECURITY;
-- No client policy: credentials are service-role-only and are exposed only as masked status through the gateway.

INSERT INTO tenant_ai_provider_credentials (tenant_id, provider, api_key_enc, base_url)
SELECT tenant_id, 'openai', openai_key_enc, NULL
FROM tenant_ai_keys
WHERE openai_key_enc IS NOT NULL
ON CONFLICT (tenant_id, provider) DO NOTHING;

INSERT INTO tenant_ai_provider_credentials (tenant_id, provider, api_key_enc, base_url)
SELECT
  tenant_id,
  'openai-compatible',
  COALESCE(chat_api_key_enc, openai_key_enc),
  COALESCE(chat_base_url, 'https://api.openai.com/v1')
FROM tenant_ai_keys
WHERE chat_api_key_enc IS NOT NULL OR openai_key_enc IS NOT NULL
ON CONFLICT (tenant_id, provider) DO NOTHING;

-- Keep the legacy AI columns for one rollback window. Application code stops reading
-- them in this release; a later cleanup migration can drop them after production cutover.
