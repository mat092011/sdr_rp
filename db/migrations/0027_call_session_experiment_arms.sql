-- E15 step 1: A/B switches pinned per call.
--
-- The arm of every experiment is decided once, at POST /ai/call-session/start, from the tenant's
-- `settings.experiments`, and pinned on the call's row for its whole length — the same place and
-- the same reason as `tts_engine` (0005): the client never chooses, and a settings edit mid-call
-- cannot move a call between arms. Routes that write usage for the call read it back from here and
-- stamp it on `usage_events.metadata.arms`, which is where an analysis reads it: completed and
-- abandoned rows of this table are swept after 24 h (0022), the usage log is append-only.
--
--   experiment_arms — e.g. {"fillers": "on"}. NULL on rows created before this migration and on rows
--                     inserted by the legacy PUT /ai/call-session upsert; readers treat NULL as
--                     "arm unknown" and stamp nothing, rather than guessing a default after the fact.
--
-- Keep the shape in sync with ExperimentArms in gateway/src/types/index.ts.
-- Applied automatically: deploy.yml runs scripts/migrate.ts against prod before the build, and
-- deploy-staging.yml does the same against sdr_staging.

ALTER TABLE call_sessions
  ADD COLUMN experiment_arms jsonb;
