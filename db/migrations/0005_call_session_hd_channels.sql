-- Cartesia TTS (Phase E): HD-audio channel admission control.
--
-- The Cartesia Scale tier caps concurrent TTS streams (15). `call_sessions` becomes the channel
-- registry: the engine is chosen once at call start under a per-tenant advisory lock, pinned here for
-- the whole call, and a call over the cap is served by the Standard (OpenAI) engine instead.
--
--   tts_engine   — the engine pinned for this call. NULL on rows created before this migration (and by
--                  the legacy PUT /ai/call-session upsert); readers fall back to the global
--                  AI_TTS_PROVIDER, which is exactly the pre-Phase-E behaviour.
--   last_seen_at — client heartbeat (~30 s). A channel unseen for longer than AI_HD_CHANNEL_TTL_MS
--                  (90 s = 3 missed beats) is counted free, so a crashed tab cannot hold a channel.
--                  Reclaim is count-only: `status` is never rewritten, because the resume-draft feature
--                  relies on stale 'active' rows surviving indefinitely.
--
-- Keep the engine set in sync with the pinned-engine union in gateway/src/types/db.ts.
-- Applied automatically: deploy.yml runs scripts/migrate.ts against prod before the build, and
-- deploy-staging.yml does the same against sdr_staging.

ALTER TABLE call_sessions
  ADD COLUMN tts_engine text
    CHECK (tts_engine IS NULL OR tts_engine IN ('cartesia', 'openai'));

ALTER TABLE call_sessions
  ADD COLUMN last_seen_at timestamptz NOT NULL DEFAULT now();

-- Serves the admission-control count: HD channels in use for one tenant, freshness-filtered.
CREATE INDEX idx_call_sessions_hd_channels
  ON call_sessions (tenant_id, last_seen_at)
  WHERE status = 'active' AND tts_engine = 'cartesia';
