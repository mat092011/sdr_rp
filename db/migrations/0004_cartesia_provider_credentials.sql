-- Cartesia TTS (Phase B): allow a per-tenant `cartesia` credential row. Cartesia has no base_url of its
-- own (endpoint/version live in gateway config), so it satisfies the same "base_url IS NULL" branch as
-- `openai`. Both CHECKs created with the table in 0000_baseline.sql must be widened, or a `cartesia`
-- row satisfies neither branch and is rejected.
--
-- Keep the provider set in sync with AiCredentialProvider in gateway/src/types/db.ts.
-- Applied automatically: deploy.yml runs scripts/migrate.ts against prod before the build, and
-- deploy-staging.yml does the same against sdr_staging. No manual push step.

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
