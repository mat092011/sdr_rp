-- Run this manually in Supabase Studio (local dev) to trigger usage aggregation
-- In production, pg_cron handles this automatically every hour.

-- Aggregate ALL historical events (not just last hour) — useful for dev/testing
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
GROUP BY tenant_id, date_trunc('day', created_at)::date
ON CONFLICT (tenant_id, date) DO UPDATE SET
  emails_generated   = EXCLUDED.emails_generated,
  signals_researched = EXCLUDED.signals_researched,
  calls_completed    = EXCLUDED.calls_completed,
  tokens_in          = EXCLUDED.tokens_in,
  tokens_out         = EXCLUDED.tokens_out,
  active_users       = EXCLUDED.active_users;
