-- Cartesia TTS (Phase B): allow a per-tenant `cartesia` credential row. Cartesia has no base_url of its
-- own (endpoint/version live in gateway config), so it satisfies the same "base_url IS NULL" branch as
-- `openai`. Both CHECKs from 0034 must be widened, or a `cartesia` row is rejected by neither branch.
-- Prod is manual: run `supabase db push` after merge.

ALTER TABLE tenant_ai_provider_credentials
  DROP CONSTRAINT IF EXISTS tenant_ai_provider_credentials_provider_check;
ALTER TABLE tenant_ai_provider_credentials
  DROP CONSTRAINT IF EXISTS tenant_ai_provider_credentials_check;

ALTER TABLE tenant_ai_provider_credentials
  ADD CONSTRAINT tenant_ai_provider_credentials_provider_check
  CHECK (provider IN ('openai', 'openai-compatible', 'cartesia'));

ALTER TABLE tenant_ai_provider_credentials
  ADD CONSTRAINT tenant_ai_provider_credentials_check
  CHECK (
    (provider = 'openai-compatible' AND base_url IS NOT NULL)
    OR (provider IN ('openai', 'cartesia') AND base_url IS NULL)
  );
