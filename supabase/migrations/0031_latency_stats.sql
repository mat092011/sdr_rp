-- Phase 0 latency metrics: percentiles over timing keys stored in usage_events.metadata.
-- Postgres computes p50/p95 so the gateway never pulls raw events. See
-- docs/phase0-latency-metrics-plan.md. Old events without timing keys are ignored.
CREATE OR REPLACE FUNCTION public.latency_stats(days int DEFAULT 7)
RETURNS TABLE (
  event_type text,
  ai_provider text,
  metric text,
  p50 numeric,
  p95 numeric,
  n bigint
)
LANGUAGE sql
STABLE
AS $$
  WITH src AS (
    SELECT
      e.event_type,
      COALESCE(e.ai_provider, 'n/a') AS ai_provider,
      kv.key AS metric,
      (kv.value)::numeric AS ms
    FROM public.usage_events e,
         LATERAL jsonb_each_text(e.metadata) AS kv(key, value)
    WHERE e.created_at > now() - make_interval(days => days)
      AND kv.key IN ('sttMs', 'llmTtfbMs', 'llmTotalMs', 'ttsTtfbMs', 'aiMs')
      AND kv.value ~ '^[0-9]+$'
  )
  SELECT
    src.event_type,
    src.ai_provider,
    src.metric,
    percentile_cont(0.5) WITHIN GROUP (ORDER BY src.ms) AS p50,
    percentile_cont(0.95) WITHIN GROUP (ORDER BY src.ms) AS p95,
    count(*) AS n
  FROM src
  GROUP BY 1, 2, 3
  ORDER BY 1, 3;
$$;
