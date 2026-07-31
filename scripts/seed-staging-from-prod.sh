#!/usr/bin/env bash
# seed-staging-from-prod.sh — copy prod data into the staging database.
#
# RUN ON THE HETZNER SERVER (ssh deploy@135.181.207.204), NOT on a dev machine.
# Both databases are local to that box (sdr_prod and sdr_staging in the same cluster).
# Requires postgresql-client-17 (pg_dump/psql).
# Reads PROD_DATABASE_URL and STAGING_DATABASE_URL from ~/.seed-staging.env (chmod 600).
#
# Copies: the Better Auth identities and credentials (so prod logins work on staging)
# and all public data EXCEPT encrypted AI credentials (undecryptable with staging's own
# ENCRYPTION_KEY) and usage logs (kept out to keep the copy small).
# Sessions and verification tokens are deliberately NOT copied — they are signed with
# the environment's own BETTER_AUTH_SECRET and are meaningless across environments.
# After restore, forces every tenant onto the platform AI key (usePlatformAiKey).
set -euo pipefail

set -a; source "${SEED_ENV_FILE:-$HOME/.seed-staging.env}"; set +a

: "${PROD_DATABASE_URL:?PROD_DATABASE_URL not set in seed env file}"
: "${STAGING_DATABASE_URL:?STAGING_DATABASE_URL not set in seed env file}"

# --- Safety guards: never write to prod ---
case "$STAGING_DATABASE_URL" in
  *sdr_prod*) echo "FATAL: STAGING_DATABASE_URL points at the PROD database. Aborting."; exit 1 ;;
esac
case "$PROD_DATABASE_URL" in
  *sdr_prod*) ;;
  *) echo "FATAL: PROD_DATABASE_URL does not look like the prod database. Aborting."; exit 1 ;;
esac

WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

echo "=== dump prod identities (auth_user + auth_account) ==="
pg_dump "$PROD_DATABASE_URL" --data-only --no-owner --no-privileges \
  -t public.auth_user -t public.auth_account > "$WORK/auth.sql"

echo "=== dump prod app data (identities, AI creds and usage excluded) ==="
pg_dump "$PROD_DATABASE_URL" --data-only --no-owner --no-privileges --schema=public \
  --exclude-table='public.auth_*' \
  --exclude-table='public.schema_migrations' \
  --exclude-table-data='public.tenant_ai_provider_credentials' \
  --exclude-table-data='public.tenant_ai_keys' \
  --exclude-table-data='public.usage_events' \
  --exclude-table-data='public.usage_daily' \
  > "$WORK/public.sql"

echo "=== wipe staging data ==="
# Truncates every public table, discovered from pg_tables rather than a fixed list, so it keeps
# working as tables come and go. schema_migrations is preserved so the migration history stays
# intact. Prompts are unaffected either way: they ship from the sdr_rp_prompts repo, not the DB,
# so reseeding staging from prod no longer clobbers a staging prompt experiment.
psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
DO $$
DECLARE stmt text;
BEGIN
  SELECT 'TRUNCATE TABLE '
       || string_agg(format('%I.%I', schemaname, tablename), ', ')
       || ' CASCADE'
    INTO stmt
    FROM pg_tables
   WHERE schemaname = 'public' AND tablename <> 'schema_migrations';
  EXECUTE stmt;
END $$;
COMMIT;
SQL

echo "=== restore identities then app data (FK-safe order) ==="
# public.users.id references auth_user.id, so identities must land first. Within each
# file pg_dump emits table data in dependency order.
psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction \
  -f "$WORK/auth.sql" \
  -f "$WORK/public.sql"

echo "=== staging fixups: force platform AI key for all tenants ==="
psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
UPDATE public.tenants
SET settings = jsonb_set(coalesce(settings, '{}'::jsonb),
                         '{features,usePlatformAiKey}', 'true'::jsonb);
SQL

echo "=== done. prod logins now work on staging; AI uses the platform key. ==="
