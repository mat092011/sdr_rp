-- C6a: Deepgram as a transcription provider, so Train STT can stream instead of batching.
--
-- STT costs 810 ms fixed + 26.6 ms per second of audio on the fallback path (measurements.md §3.1),
-- preceded by a 1200 ms client silence detector — all dead time, because nothing overlaps any of it.
-- Deepgram Nova-3 streams: transcription overlaps speech, the transcript is complete when speech
-- ends, and provider-side endpointing replaces the client detector.
--
-- `deepgram` carries no base_url, like `cartesia`: the endpoint and API version live in config
-- (AI_DEEPGRAM_BASE_URL / AI_DEEPGRAM_WS_URL), not in the credential, so a key rotation never has to
-- restate the endpoint. Same shape as 0004_cartesia_provider_credentials.sql.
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
  CHECK (provider IN ('openai', 'openai-compatible', 'openai-compatible-train', 'cartesia', 'deepgram'));

ALTER TABLE tenant_ai_provider_credentials
  ADD CONSTRAINT tenant_ai_provider_credentials_check
  CHECK (
    (provider IN ('openai-compatible', 'openai-compatible-train') AND base_url IS NOT NULL)
    OR (provider IN ('openai', 'cartesia', 'deepgram') AND base_url IS NULL)
  );
