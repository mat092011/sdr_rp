-- Drop the `realtimeTrain` feature flag from every tenant.
--
-- Train no longer has a Realtime lane: the call simulator is STT -> LLM -> TTS and nothing else, so
-- the flag gates nothing and the gateway route it unlocked (`POST /ai/realtime-session`) is gone.
-- Realtime itself stays — it is the voice assistant's transport (`POST /ai/assistant-session`),
-- which has never had a tenant flag.
--
-- Left behind, the key would be a live-looking switch that does nothing, in the one place operators
-- look for switches. `0024_demo_funnel.sql` seeds it on the demo tenant and
-- `docs/database-operations.ru.md` documented setting it by hand, so there is no single row to fix.
--
-- `0024` is checksum-guarded and already applied everywhere, so it is left exactly as it is: on a
-- fresh database it seeds the key and this migration, running after it, takes it straight back out.
-- Idempotent, and a no-op on a tenant that never carried the flag.
UPDATE tenants
   SET settings = jsonb_set(settings, '{features}', (settings->'features') - 'realtimeTrain')
 WHERE settings ? 'features'
   AND settings->'features' ? 'realtimeTrain';
