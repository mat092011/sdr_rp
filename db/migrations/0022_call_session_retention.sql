-- Call-session retention: a third status, and something that actually deletes.
--
-- Until now `call_sessions` rows were immortal. A call that ended properly flipped to 'completed'
-- and stayed; a closed tab left the row 'active' forever, which per E10 (1146 call_turn events
-- against 4 completions in 30 days) is the normal outcome rather than an edge case. Every row
-- carries a full transcript, so this was an unbounded store of conversation text with no expiry.
--
-- What made cleanup impossible was the resume-draft feature: it depended on stale 'active' rows
-- surviving indefinitely, which is why 0005 says outright that `status` is never rewritten. Resume
-- is being removed, so the lifecycle can close:
--
--   active     — a live call. Counts against the HD channel cap while `last_seen_at` is fresh.
--   abandoned  — ended without a decision (tab closed, connection lost). Frees the channel at once
--                and waits for the rep to ask for a coach report or delete it.
--   completed  — decided. The report, if any, lives in `call_reports`; the row itself is leftover.
--
-- `status` is plain text with no CHECK constraint, so the new value needs no column change.
--
-- Applied automatically: deploy.yml runs scripts/migrate.ts against prod before the build, and
-- deploy-staging.yml does the same against sdr_staging.

-- Serves both the per-user lookup behind the abandoned-call banner and the sweep's delete pass.
CREATE INDEX IF NOT EXISTS idx_call_sessions_retention
  ON call_sessions (user_id, updated_at)
  WHERE status IN ('abandoned', 'completed');

-- Backfill the rows that predate this lifecycle. Scoped by `last_seen_at`, NOT by status alone:
-- migrations run on the server before the build, while the previous release is still serving, so an
-- unscoped update would declare a call that is happening right now abandoned — dropping its draft
-- and unpinning its TTS engine mid-conversation. Anything heard from in the last five minutes is
-- left for the running gateway to finish; if it really is dead, the hourly sweep takes it.
UPDATE call_sessions
  SET status = 'abandoned', updated_at = now()
  WHERE status = 'active'
    AND last_seen_at < now() - INTERVAL '5 minutes';

/**
 * Declare dead calls abandoned, then delete what nobody claimed.
 *
 * Two passes rather than one so the retention clock starts when a call was declared over, not when
 * the rep last spoke — otherwise a call abandoned 23 hours ago would be swept before its owner ever
 * saw the offer to build a report from it.
 */
CREATE OR REPLACE FUNCTION public.sweep_abandoned_call_sessions()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  -- Pass 1 — backstop for the beacon that never left (browser crash, power loss, no connectivity).
  -- Five minutes is deliberately far past AI_HD_CHANNEL_TTL_MS (90 s): the channel was already
  -- counted free at the TTL, so this pass is about the row, and being conservative here costs
  -- nothing while a false positive would kill a live call's draft.
  UPDATE call_sessions
    SET status = 'abandoned', updated_at = now()
    WHERE status = 'active'
      AND last_seen_at < now() - INTERVAL '5 minutes';

  -- Pass 2 — the 24-hour rule. 'completed' rows are included because nothing reads them: the
  -- gateway's three readers (the active lookup, the pinned-engine resolver and the admission count)
  -- all filter `status = 'active'`, and a saved report lives in `call_reports`, not here.
  DELETE FROM call_sessions
    WHERE status IN ('abandoned', 'completed')
      AND updated_at < now() - INTERVAL '24 hours';
END;
$$;

-- Re-declared in full (last stated in 0017) with one line added at the end. CREATE OR REPLACE cannot
-- patch a function body, so the whole thing is restated; nothing above the sweep call changed.
--
-- The sweep hangs off the aggregation entry point rather than taking its own timer because pg_cron
-- is gone (0003) and its replacement, sdr-usage-aggregate@.timer, is already installed and running
-- hourly against both databases. Hanging the sweep here means the retention rule ships with this
-- migration and needs no SSH and no new systemd unit on two servers — a retention rule that requires
-- a manual install is a retention rule that quietly never runs.
CREATE OR REPLACE FUNCTION public.aggregate_usage_hourly()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.usage_daily (
    tenant_id,
    date,
    emails_generated,
    signals_researched,
    calls_completed,
    tokens_in,
    tokens_out,
    cost_usd,
    active_users
  )
  SELECT
    tenant_id,
    date_trunc('day', created_at)::date AS date,
    COUNT(*) FILTER (WHERE event_type = 'email_generated'),
    COUNT(*) FILTER (WHERE event_type = 'signal_researched'),
    COUNT(*) FILTER (WHERE event_type = 'call_completed'),
    COALESCE(SUM(tokens_in), 0),
    COALESCE(SUM(tokens_out), 0),
    COALESCE(SUM(cost_usd), 0),
    COUNT(DISTINCT user_id)
  FROM public.usage_events
  WHERE
    created_at >= date_trunc('hour', now()) - INTERVAL '1 hour'
    AND created_at < date_trunc('hour', now())
  GROUP BY tenant_id, date_trunc('day', created_at)::date
  ON CONFLICT (tenant_id, date) DO UPDATE SET
    emails_generated = usage_daily.emails_generated + EXCLUDED.emails_generated,
    signals_researched = usage_daily.signals_researched + EXCLUDED.signals_researched,
    calls_completed = usage_daily.calls_completed + EXCLUDED.calls_completed,
    tokens_in = usage_daily.tokens_in + EXCLUDED.tokens_in,
    tokens_out = usage_daily.tokens_out + EXCLUDED.tokens_out,
    cost_usd = usage_daily.cost_usd + EXCLUDED.cost_usd,
    active_users = GREATEST(usage_daily.active_users, EXCLUDED.active_users);

  PERFORM public.sweep_abandoned_call_sessions();
END;
$$;
