#!/usr/bin/env bash
# reset-staging-db.sh — rebuild the staging DB from the CURRENT branch's migrations.
#
# RUN ON THE HETZNER SERVER, from the ~/sdr_rp-staging checkout (uses that checkout's
# db/migrations). Use when switching staging between branches whose migrations diverge —
# an incremental run then trips the migration runner's checksum guard, or silently skips
# a reused migration number. Drops and recreates schema public, replays every migration,
# and reseeds from prod.
#
# Reads STAGING_DATABASE_URL (and, via the seed script, PROD_DATABASE_URL) from
# ~/.seed-staging.env (chmod 600).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")"

set -a; source "${SEED_ENV_FILE:-$HOME/.seed-staging.env}"; set +a
: "${STAGING_DATABASE_URL:?STAGING_DATABASE_URL not set in seed env file}"

# Never point a reset at production.
case "$STAGING_DATABASE_URL" in
  *sdr_prod*) echo "FATAL: STAGING_DATABASE_URL points at the PROD database. Aborting."; exit 1 ;;
esac

export PATH="$HOME/.bun/bin:$PATH"
cd "$ROOT"

echo "=== drop schema public + replay all migrations from this branch ==="
# migrate.ts --reset does the DROP SCHEMA public CASCADE / CREATE SCHEMA itself and
# refuses to run against a non-localhost host or with NODE_ENV=production, so that
# guard lives in one place instead of being reimplemented here.
DATABASE_URL="$STAGING_DATABASE_URL" NODE_ENV=staging bun scripts/migrate.ts --reset

echo "=== reseed from prod ==="
bash "$SCRIPT_DIR/seed-staging-from-prod.sh"

echo "=== reset complete ==="
echo "Verify a staging login still works before handing the environment back."
