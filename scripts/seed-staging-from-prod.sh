#!/usr/bin/env bash
# seed-staging-from-prod.sh — copy prod data into the STAGING Supabase project.
#
# RUN ON THE HETZNER SERVER (ssh deploy@135.181.207.204), NOT on a dev machine.
# Requires postgresql-client-17 (pg_dump/psql).
# Reads PROD_DB_URL and STAGING_DB_URL from ~/.seed-staging.env (chmod 600).
# Both must be SESSION-POOLER strings (port 5432).
#
# Copies: auth.users + auth.identities (so prod logins work on staging) and all
# public.* data EXCEPT encrypted AI credentials (undecryptable with staging's
# fresh ENCRYPTION_KEY) and usage logs (kept out to stay under free-tier size).
# After restore, forces every tenant onto the platform AI key (usePlatformAiKey).
set -euo pipefail

source "${SEED_ENV_FILE:-$HOME/.seed-staging.env}"

: "${PROD_DB_URL:?PROD_DB_URL not set in seed env file}"
: "${STAGING_DB_URL:?STAGING_DB_URL not set in seed env file}"

PROD_REF="lxpjkfjufpybvdixcwrg"

# --- Safety guards: never write to prod ---
case "$STAGING_DB_URL" in
  *"$PROD_REF"*) echo "FATAL: STAGING_DB_URL points at the PROD project ($PROD_REF). Aborting."; exit 1 ;;
esac
case "$PROD_DB_URL" in
  *"$PROD_REF"*) ;;
  *) echo "FATAL: PROD_DB_URL does not look like the prod project ($PROD_REF). Aborting."; exit 1 ;;
esac

WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

echo "=== dump prod auth (users + identities) ==="
pg_dump "$PROD_DB_URL" --data-only --no-owner --no-privileges \
  -t auth.users -t auth.identities > "$WORK/auth.sql"

echo "=== dump prod public data (AI creds + usage excluded) ==="
pg_dump "$PROD_DB_URL" --data-only --no-owner --no-privileges --schema=public \
  --exclude-table-data='public.tenant_ai_provider_credentials' \
  --exclude-table-data='public.tenant_ai_keys' \
  --exclude-table-data='public.usage_events' \
  --exclude-table-data='public.usage_daily' \
  > "$WORK/public.sql"

echo "=== wipe staging data ==="
# Truncate auth.users (cascades to identities/sessions/public.users) plus EVERY public
# table — including migration-seeded global rows (ai_prompts, train_prompts) that don't
# reference tenants and would otherwise collide with the prod restore. Schema and the
# supabase_migrations history (other schemas) are untouched.
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
TRUNCATE auth.users CASCADE;
DO $$
DECLARE stmt text;
BEGIN
  SELECT 'TRUNCATE TABLE '
       || string_agg(format('%I.%I', schemaname, tablename), ', ')
       || ' CASCADE'
    INTO stmt
    FROM pg_tables WHERE schemaname = 'public';
  EXECUTE stmt;
END $$;
COMMIT;
SQL

echo "=== restore auth then public (FK-safe order) ==="
# pg_dump --data-only emits tables in FK-dependency order, and auth.users has no
# trigger that auto-creates public.users, so a plain ordered restore satisfies FKs
# without needing superuser-only session_replication_role tricks.
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 --single-transaction \
  -f "$WORK/auth.sql" \
  -f "$WORK/public.sql"

echo "=== staging fixups: force platform AI key for all tenants ==="
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 <<'SQL'
UPDATE public.tenants
SET settings = jsonb_set(coalesce(settings, '{}'::jsonb),
                         '{features,usePlatformAiKey}', 'true'::jsonb);
SQL

echo "=== done. prod logins now work on staging; AI uses the platform key. ==="
