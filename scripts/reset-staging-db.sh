#!/usr/bin/env bash
# reset-staging-db.sh — rebuild the staging DB from the CURRENT branch's migrations.
#
# RUN ON THE HETZNER SERVER, from the ~/sdr_rp-staging checkout (uses that checkout's
# supabase/migrations). Use when switching staging between branches whose migrations
# diverge — an incremental `supabase db push` then hits history-mismatch errors or
# silently skips a reused migration number. This drops every object inside the public
# schema (but NOT the schema itself — dropping/recreating public would get a new OID and
# silently break Supabase's default grants for service_role/anon/authenticated), clears
# the migration history, replays all migrations, and reseeds from prod.
#
# Reads PROD_DB_URL / STAGING_DB_URL from ~/.seed-staging.env (chmod 600).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")"

source "${SEED_ENV_FILE:-$HOME/.seed-staging.env}"
: "${STAGING_DB_URL:?STAGING_DB_URL not set in seed env file}"

PROD_REF="lxpjkfjufpybvdixcwrg"
case "$STAGING_DB_URL" in
  *"$PROD_REF"*) echo "FATAL: STAGING_DB_URL points at the PROD project ($PROD_REF). Aborting."; exit 1 ;;
esac

export PATH="$HOME/.bun/bin:$PATH"
cd "$ROOT"

echo "=== drop all public objects + clear migration history ==="
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT table_name FROM information_schema.views WHERE table_schema = 'public' LOOP
    EXECUTE format('DROP VIEW IF EXISTS public.%I CASCADE', r.table_name);
  END LOOP;
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP TABLE IF EXISTS public.%I CASCADE', r.tablename);
  END LOOP;
  FOR r IN SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
             FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS public.%I(%s) CASCADE', r.proname, r.args);
  END LOOP;
  FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public' LOOP
    EXECUTE format('DROP SEQUENCE IF EXISTS public.%I CASCADE', r.sequence_name);
  END LOOP;
END $$;
-- Reset migration history so `db push` replays every migration from scratch.
DO $$
BEGIN
  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    DELETE FROM supabase_migrations.schema_migrations;
  END IF;
END $$;
COMMIT;
SQL

echo "=== reapply all migrations from this branch ==="
bunx --bun supabase db push --db-url "$STAGING_DB_URL" --include-all --yes

echo "=== reseed from prod ==="
bash "$SCRIPT_DIR/seed-staging-from-prod.sh"

echo "=== reset complete ==="
echo "Note: the custom_access_token_hook function was recreated with the same name, so the"
echo "dashboard auth-hook toggle stays valid. Verify a staging login still works."
