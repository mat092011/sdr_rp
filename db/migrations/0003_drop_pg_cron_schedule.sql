-- Stop scheduling usage aggregation through pg_cron.
--
-- pg_cron's `cron.database_name` is a postmaster-level setting, so one cluster can
-- only schedule jobs for ONE database. With prod and staging sharing a cluster,
-- whichever database loses that setting silently stops aggregating — and
-- enforceDemoLimit() reads usage_daily, so stale aggregates mean wrong quotas.
--
-- Aggregation now runs from a systemd timer per database (sdr-usage-aggregate@.timer,
-- documented in README.md), which needs no extension, no superuser and no restart.
-- public.aggregate_usage_hourly() itself is unchanged and still the entry point.
--
-- Guarded like 0001: absent extension, absent job, or a role without cron privileges
-- must never block a deploy.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN
      PERFORM cron.unschedule('aggregate-usage-hourly');
      RAISE NOTICE 'unscheduled pg_cron job aggregate-usage-hourly';
    EXCEPTION
      -- No such job (already gone, or scheduled in another database).
      WHEN raise_exception OR no_data_found THEN
        RAISE NOTICE 'pg_cron job aggregate-usage-hourly not present; nothing to unschedule';
      WHEN insufficient_privilege THEN
        RAISE NOTICE 'pg_cron present but not permitted for this role; skipping unschedule';
    END;
  END IF;
END;
$$;
