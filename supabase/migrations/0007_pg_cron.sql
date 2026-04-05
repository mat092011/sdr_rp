-- pg_cron: aggregate usage_events into usage_daily every hour
-- NOTE: pg_cron must be enabled in the Supabase project settings.
-- For local dev, run supabase/scripts/aggregate_usage_now.sql manually.

-- Create the aggregation function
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
    COUNT(DISTINCT user_id)
  FROM public.usage_events
  WHERE
    created_at >= date_trunc('hour', now()) - INTERVAL '1 hour'
    AND created_at < date_trunc('hour', now())
  GROUP BY tenant_id, date_trunc('day', created_at)::date
  ON CONFLICT (tenant_id, date) DO UPDATE SET
    emails_generated    = usage_daily.emails_generated    + EXCLUDED.emails_generated,
    signals_researched  = usage_daily.signals_researched  + EXCLUDED.signals_researched,
    calls_completed     = usage_daily.calls_completed     + EXCLUDED.calls_completed,
    tokens_in           = usage_daily.tokens_in           + EXCLUDED.tokens_in,
    tokens_out          = usage_daily.tokens_out          + EXCLUDED.tokens_out,
    active_users        = GREATEST(usage_daily.active_users, EXCLUDED.active_users);
END;
$$;

-- Schedule the cron job (requires pg_cron extension enabled in Supabase dashboard)
-- Uncomment below when pg_cron is available:
/*
SELECT cron.schedule(
  'aggregate-usage-hourly',
  '0 * * * *',
  $$ SELECT public.aggregate_usage_hourly(); $$
);
*/
