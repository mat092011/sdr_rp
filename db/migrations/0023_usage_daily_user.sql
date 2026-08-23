-- Per-user daily activity, so the dashboard can be about the person using it.
--
-- `usage_daily` is keyed on (tenant_id, date) and has no user_id column, so every number on the
-- dashboard today is a whole-team number. A "personal activity report" (roadmap §2.4 item 3) cannot
-- be built on it, and the activity calendar needs a year of history where /usage/summary returns 30
-- days.
--
-- §5.1 offered two shapes: add user_id to usage_daily, or a second table. This takes the second.
-- Adding the column would change usage_daily's primary key, and every existing reader — the demo
-- quota check, /usage/summary, /admin/usage, /admin/tenants/:id/usage — would silently start
-- returning one row per user where it expects one row per tenant. A separate table costs a little
-- duplication and breaks nothing.
--
-- Deliberately narrower than usage_daily: three activity counts, no tokens and no cost. Those are
-- billing questions and they are asked per tenant; a column here would be a second place to keep
-- them correct for no reader.

CREATE TABLE IF NOT EXISTS public.usage_daily_user (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date date NOT NULL,
  calls_completed int NOT NULL DEFAULT 0,
  emails_generated int NOT NULL DEFAULT 0,
  signals_researched int NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, user_id, date)
);

-- The dashboard's only query: one user's whole history, newest first. The primary key already
-- covers (tenant_id, user_id, date), so this exists for the ORDER BY, not the lookup.
CREATE INDEX IF NOT EXISTS idx_usage_daily_user_date
  ON public.usage_daily_user (tenant_id, user_id, date DESC);

/**
 * Recompute the last `p_days` days of per-user activity from `usage_events`.
 *
 * Note what this is NOT: it does not add a delta the way aggregate_usage_hourly() does for
 * usage_daily. It recomputes each affected day from source and overwrites. That one difference is
 * what makes the backfill and the hourly pass the same code:
 *
 *   - Running it twice over the same window is a no-op, so the backfill below cannot double-count
 *     against an hourly run that fires while the migration is committing.
 *   - A missed hour repairs itself on the next run, instead of leaving a hole nobody will ever see.
 *   - The backfill is one call with a large p_days, not a second query to keep in step with this one.
 *
 * The cost is scanning a day of events per hour instead of an hour of them, grouped in Postgres.
 * `idx_usage_events_tenant_date` covers the range, and a tenant-day is thousands of rows.
 *
 * Day boundaries use `date_trunc('day', created_at)` — the same expression usage_daily has always
 * used, so both rollups agree on where a day starts whatever the server's TimeZone is set to.
 */
CREATE OR REPLACE FUNCTION public.rollup_usage_daily_user(p_days int DEFAULT 2)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.usage_daily_user (
    tenant_id,
    user_id,
    date,
    calls_completed,
    emails_generated,
    signals_researched
  )
  SELECT
    tenant_id,
    user_id,
    date_trunc('day', created_at)::date AS date,
    COUNT(*) FILTER (WHERE event_type = 'call_completed'),
    COUNT(*) FILTER (WHERE event_type = 'email_generated'),
    COUNT(*) FILTER (WHERE event_type = 'signal_researched')
  FROM public.usage_events
  WHERE
    created_at >= date_trunc('day', now()) - make_interval(days => p_days)
    AND event_type IN ('call_completed', 'email_generated', 'signal_researched')
  GROUP BY tenant_id, user_id, date_trunc('day', created_at)::date
  ON CONFLICT (tenant_id, user_id, date) DO UPDATE SET
    calls_completed = EXCLUDED.calls_completed,
    emails_generated = EXCLUDED.emails_generated,
    signals_researched = EXCLUDED.signals_researched;
END;
$$;

-- Backfill. 100 years rather than 365 days: the table is new, this runs exactly once, and capping it
-- at the window the dashboard happens to render today would leave a permanent seam at the boundary
-- if that window is ever widened.
SELECT public.rollup_usage_daily_user(36500);

-- Re-declared in full (last stated in 0022) with one line added. CREATE OR REPLACE cannot patch a
-- function body, so the whole thing is restated; nothing above the new PERFORM changed.
--
-- Hung off the same entry point as the retention sweep, and for the same reason: sdr-usage-aggregate@
-- .timer already runs hourly against prod and staging, so this ships with the migration and needs no
-- SSH and no new systemd unit.
--
-- Two days of window, not one. The pass has to be able to fix a day it already wrote — a run just
-- after midnight would otherwise leave yesterday frozen at whatever it held at 23:00.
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
  PERFORM public.rollup_usage_daily_user(2);
END;
$$;
