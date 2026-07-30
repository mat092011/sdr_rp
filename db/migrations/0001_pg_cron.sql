-- Schedule hourly usage aggregation when pg_cron is available.
-- Skips silently when the extension is absent (local dev) or when the migrating
-- role lacks USAGE on the cron schema — scheduling is an ops concern and must
-- never block a deploy. Grant with:
--   GRANT USAGE ON SCHEMA cron TO <app_role>;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_extension
    WHERE extname = 'pg_cron'
  ) THEN
    BEGIN
      EXECUTE $schedule$
        SELECT cron.schedule(
          'aggregate-usage-hourly',
          '0 * * * *',
          'SELECT public.aggregate_usage_hourly();'
        )
      $schedule$;
    EXCEPTION
      WHEN insufficient_privilege THEN
        RAISE NOTICE 'pg_cron present but not permitted for this role; skipping schedule';
    END;
  END IF;
END;
$$;
