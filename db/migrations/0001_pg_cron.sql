-- Schedule hourly usage aggregation when pg_cron is available.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_extension
    WHERE extname = 'pg_cron'
  ) THEN
    EXECUTE $schedule$
      SELECT cron.schedule(
        'aggregate-usage-hourly',
        '0 * * * *',
        'SELECT public.aggregate_usage_hourly();'
      )
    $schedule$;
  END IF;
END;
$$;
