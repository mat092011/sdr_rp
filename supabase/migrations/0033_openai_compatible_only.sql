-- OpenAI-compatible chat configuration. The encrypted OpenAI key remains the
-- official OpenAI credential used by web search and audio endpoints.
ALTER TABLE tenant_ai_keys
  ADD COLUMN IF NOT EXISTS chat_base_url text,
  ADD COLUMN IF NOT EXISTS chat_api_key_enc text;

-- The application no longer selects a provider per tenant. Existing OpenAI
-- keys continue to work for chat against the default official OpenAI endpoint.
ALTER TABLE tenants DROP COLUMN IF EXISTS ai_provider;

-- Gemini and Anthropic credentials are intentionally removed. They are no
-- longer reachable by application code after this migration.
ALTER TABLE tenant_ai_keys
  DROP COLUMN IF EXISTS gemini_key_enc,
  DROP COLUMN IF EXISTS anthropic_key_enc;
