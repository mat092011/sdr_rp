#!/usr/bin/env bash
# dump-staging-to-local.sh — copy the staging database onto this dev machine.
#
# RUN ON A DEV MACHINE, not on the server. Staging Postgres listens on localhost
# of the Hetzner box only, so the dump comes back over ssh; the local target is
# the Docker Postgres from compose.yml.
#
# Mirrors scripts/seed-staging-from-prod.sh in what it copies and what it
# refuses to: identities and app data yes, encrypted AI credentials and usage
# logs no. The credentials are encrypted with staging's ENCRYPTION_KEY and are
# undecryptable here; sessions are signed with staging's BETTER_AUTH_SECRET and
# mean nothing locally, so neither travels.
#
#   SSH_TARGET=deploy@135.181.207.204 bash scripts/dump-staging-to-local.sh
#
# Requires: ssh access to the box, psql 17 locally, and STAGING_DATABASE_URL
# readable on the server (it lives in ~/.seed-staging.env there, chmod 600).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")"

: "${SSH_TARGET:?SSH_TARGET not set, e.g. SSH_TARGET=deploy@135.181.207.204}"
REMOTE_ENV_FILE="${REMOTE_ENV_FILE:-\$HOME/.seed-staging.env}"

# Local target: whatever the gateway is configured against.
LOCAL_DATABASE_URL="${DATABASE_URL:-}"
if [ -z "$LOCAL_DATABASE_URL" ] && [ -f "$ROOT/gateway/.env" ]; then
  LOCAL_DATABASE_URL="$(grep -E '^DATABASE_URL=' "$ROOT/gateway/.env" | tail -1 | cut -d= -f2-)"
fi
: "${LOCAL_DATABASE_URL:?DATABASE_URL not set and not found in gateway/.env}"

# --- Safety guards: this script only ever writes to a local database ---
case "$LOCAL_DATABASE_URL" in
  *sdr_prod*|*sdr_staging*)
    echo "FATAL: the local DATABASE_URL names a deployed database. Aborting."; exit 1 ;;
esac
LOCAL_HOST="$(printf '%s' "$LOCAL_DATABASE_URL" | sed -E 's#^[^/]+//([^@]*@)?([^:/?]+).*#\2#')"
case "$LOCAL_HOST" in
  localhost|127.0.0.1) ;;
  *) echo "FATAL: refusing to restore into non-local host \"$LOCAL_HOST\"."; exit 1 ;;
esac

# psql, wherever it lives. A dev machine running the compose database often has
# no client installed — on Windows in particular — and the container already
# ships a matching one, so falling back to it beats making postgresql-client a
# prerequisite. Always reads SQL from stdin: `-f` would name a path the
# container cannot see.
if command -v psql >/dev/null 2>&1; then
  run_psql() { psql "$LOCAL_DATABASE_URL" "$@"; }
else
  echo "note: no local psql; using the compose postgres container's client"
  # The container reaches its own server on localhost, whatever the host maps.
  CONTAINER_DATABASE_URL="$(printf '%s' "$LOCAL_DATABASE_URL" | sed -E 's#@[^:/?]+#@localhost#')"
  run_psql() {
    docker compose -f "$ROOT/compose.yml" exec -T postgres psql "$CONTAINER_DATABASE_URL" "$@"
  }
fi

WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

echo "=== dump staging identities (auth_user + auth_account) ==="
# public.users.id references auth_user.id, so identities restore first. Sessions
# and verification tokens are deliberately left behind.
ssh "$SSH_TARGET" "set -a; source $REMOTE_ENV_FILE; set +a; \
  pg_dump \"\$STAGING_DATABASE_URL\" --data-only --no-owner --no-privileges \
    -t public.auth_user -t public.auth_account" > "$WORK/auth.sql"

echo "=== dump staging app data (identities, AI creds and usage excluded) ==="
ssh "$SSH_TARGET" "set -a; source $REMOTE_ENV_FILE; set +a; \
  pg_dump \"\$STAGING_DATABASE_URL\" --data-only --no-owner --no-privileges --schema=public \
    --exclude-table='public.auth_*' \
    --exclude-table='public.schema_migrations' \
    --exclude-table-data='public.tenant_ai_provider_credentials' \
    --exclude-table-data='public.tenant_ai_keys' \
    --exclude-table-data='public.usage_events' \
    --exclude-table-data='public.usage_daily'" > "$WORK/public.sql"

echo "=== rebuild the local schema from THIS branch's migrations ==="
# Not a plain truncate: the branch may carry migrations staging has not seen, and
# replaying them first makes the local schema a superset the data-only restore
# fits into. If staging is *ahead*, the restore below fails loudly — which is the
# correct signal to rebase rather than something to work around.
# --reset without --seed on purpose: db/seed.sql inserts the platform and demo
# tenants at fixed ids, and staging has those same rows — a seeded database
# would collide with the restore on the primary key.
(cd "$ROOT" && bun --env-file=gateway/.env scripts/migrate.ts --reset >/dev/null)

echo "=== restore identities then app data (FK-safe order) ==="
# Concatenated rather than two -f arguments so --single-transaction still covers
# both: a half-restored database is worse than a failed one.
cat "$WORK/auth.sql" "$WORK/public.sql" | run_psql -v ON_ERROR_STOP=1 --single-transaction

echo "=== local fixups ==="
# No tenant has a usable key here (none were copied), so point every tenant at
# the platform fallback — which, with AI_TEXT_PROVIDER=mock, is a fixture.
run_psql -v ON_ERROR_STOP=1 <<'SQL'
UPDATE public.tenants
SET settings = jsonb_set(coalesce(settings, '{}'::jsonb),
                         '{features,usePlatformAiKey}', 'true'::jsonb);
SQL

# A known super-admin login from .env.local — the staging passwords came across,
# but knowing one of them is a separate problem.
(cd "$ROOT" && bun run local:admin)

echo
echo "=== done. Run the gateway without touching a provider:"
echo "    AI_TEXT_PROVIDER=mock bun run dev:gateway"
