-- What an AI request actually cost, per event.
--
-- usage_events has always recorded tokens, provider and model, but never a price, so nothing could
-- answer "which tenant is expensive" or "is the cheaper model good enough" — the two questions that
-- decide whether a model swap is worth making. Token counts cannot stand in: prices differ by two
-- orders of magnitude between models, and a request routed through OpenRouter may be served by a
-- fallback model at a different price than the one that was asked for.
--
-- Nullable, and deliberately so. Only OpenRouter reports a per-request cost (`usage.cost`, returned
-- automatically). OpenAI direct, Cartesia and the mock adapter report none, and a zero there would
-- be a lie — it would read as "this was free" rather than "we do not know". Every consumer must
-- treat NULL as unknown, not as zero.
--
-- numeric, not float: these are summed into money-shaped totals. 6 decimal places because a single
-- cheap completion is routinely a fraction of a cent.

ALTER TABLE public.usage_events
  ADD COLUMN IF NOT EXISTS cost_usd numeric(12, 6);

-- The daily rollup is a sum of known costs, so 0 is correct here — a day with no priced events
-- genuinely spent nothing we can attribute.
ALTER TABLE public.usage_daily
  ADD COLUMN IF NOT EXISTS cost_usd numeric(14, 6) NOT NULL DEFAULT 0;

-- Re-declared in full (originally in 0000_baseline.sql) with cost_usd threaded through the three
-- places it has to appear: the insert column list, the SELECT, and the conflict update. CREATE OR
-- REPLACE cannot patch a function body, so the whole thing is restated; nothing else changed.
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
END;
$$;
