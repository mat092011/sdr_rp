-- E13: give the Train call simulator its own text credential slot.
--
-- `AI_TEXT_PROVIDER` selects the provider for the whole `text` capability, so Train chat, email
-- generation, sequences, campaign chat and the coach all share one credential row. On 2026-08-04 that
-- row's base_url was moved to OpenRouter to bake off models for email generation, and the live call
-- simulator silently moved with it — different vendor, endpoint and billing account, discovered a day
-- later by accident. Train reports its own model (AI_TRAIN_MODEL is pinned at the call site), which is
-- why nothing looked different.
--
-- `openai-compatible-train` is a second *credential slot* on the same adapter, not a new provider:
-- ai-api.service.ts maps it to the same OpenAiCompatibleAdapter instance. The table is
-- UNIQUE (tenant_id, provider), so a second Compatible endpoint needs a second provider value.
--
-- An empty slot changes nothing: credentials.ts falls back to `openai-compatible` when this slot
-- resolves to nothing, so the pre-existing behaviour is the default.
--
-- Keep the provider set in sync with AiCredentialProvider in gateway/src/types/db.ts and AiProviderId
-- in gateway/src/services/ai/contracts.ts.
-- Applied automatically: deploy.yml runs scripts/migrate.ts against prod before the build, and
-- deploy-staging.yml does the same against sdr_staging. No manual push step.

ALTER TABLE tenant_ai_provider_credentials
  DROP CONSTRAINT IF EXISTS tenant_ai_provider_credentials_provider_check;
ALTER TABLE tenant_ai_provider_credentials
  DROP CONSTRAINT IF EXISTS tenant_ai_provider_credentials_check;

ALTER TABLE tenant_ai_provider_credentials
  ADD CONSTRAINT tenant_ai_provider_credentials_provider_check
  CHECK (provider IN ('openai', 'openai-compatible', 'openai-compatible-train', 'cartesia'));

ALTER TABLE tenant_ai_provider_credentials
  ADD CONSTRAINT tenant_ai_provider_credentials_check
  CHECK (
    (provider IN ('openai-compatible', 'openai-compatible-train') AND base_url IS NOT NULL)
    OR (provider IN ('openai', 'cartesia') AND base_url IS NULL)
  );
