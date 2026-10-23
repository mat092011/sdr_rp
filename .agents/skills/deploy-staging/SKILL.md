---
name: deploy-staging
description: Deploy a git branch to the staging environment (staging.neurobound.tech) so
  consultants can test ideas — including all AI features — before merging to main. Triggers
  include "deploy to staging", "push to staging", "test this branch on staging", "ship to
  staging".
allowed-tools: Bash(git push:*), Bash(git rev-parse:*), Bash(gh workflow run:*),
  Bash(gh run list:*), Bash(gh run watch:*), Bash(gh run view:*), Bash(curl:*)
---

# deploy-staging — ship a branch to staging

Staging is a full parallel stack on the prod server: its own database (`sdr_staging`, in the
same self-hosted PostgreSQL 17 cluster as `sdr_prod`, localhost only), its own
gateway (`gateway-staging`, port 3002), served at `https://staging.neurobound.tech` (API at
`https://api-staging.neurobound.tech`). It is HTTP-basic-auth gated (user `user`, password
`neurobound123`). Prod (`neurobound.tech`) is never touched by this flow.

## Steps

1. Make sure the working branch is pushed:
   ```bash
   git push -u origin HEAD
   ```

2. Trigger the staging deploy for the current branch:
   ```bash
   gh workflow run deploy-staging.yml -f branch="$(git rev-parse --abbrev-ref HEAD)"
   ```
   The workflow auto-applies that branch's `db/migrations/*` to the staging DB (on the server,
   via `bun scripts/migrate.ts` reading `STAGING_DATABASE_URL` from `~/.seed-staging.env`), then
   rebuilds the frontend + gateway on the server and reloads `gateway-staging`.

   **Switching to a branch with divergent migrations?** Add `-f reset=true` to rebuild the
   staging DB from scratch (drop schema public, replay this branch's migrations, reseed from
   prod). Incremental deploys share one linear migration history, and `migrate.ts` checksums
   every applied file — so an edited migration fails loudly and a reused number is skipped.
   `reset=true`
   wipes staging data (including other consultants' test data), so use it deliberately:
   ```bash
   gh workflow run deploy-staging.yml -f branch="$(git rev-parse --abbrev-ref HEAD)" -f reset=true
   ```

3. Watch it finish (the run takes a few seconds to register — list again if the newest run
   predates the dispatch):
   ```bash
   gh run list --workflow=deploy-staging.yml -L1
   gh run watch "$(gh run list --workflow=deploy-staging.yml -L1 --json databaseId -q '.[0].databaseId')" --exit-status
   ```

4. Verify:
   ```bash
   curl -fsS https://api-staging.neurobound.tech/health
   ```
   Then open https://staging.neurobound.tech (basic auth: `user` / `neurobound123`).

## Refresh staging data from prod

Staging data is seeded on demand, not automatically. To pull a fresh copy of prod data
(prod user logins work on staging; AI credential tables are excluded and every tenant falls
back to the platform key):

```bash
ssh deploy@135.181.207.204 'bash ~/sdr_rp-staging/scripts/seed-staging-from-prod.sh'
```

## Notes

- The workflow file is read from `main` — deploying an arbitrary branch only varies the
  `branch` **input**, not the workflow definition.
- AI features work on staging via a shared platform key in the staging gateway `.env`; no
  per-tenant keys are copied.
- If the deploy's migration step fails, read the error rather than re-running: `migrate.ts`
  aborts the deploy *before* the build, so the previous release keeps serving. A checksum
  mismatch means an already-applied migration file was edited — restore it and add a new one.
- The staging DB is localhost-only on the app server, so migrations and SQL both run over SSH;
  there is no dashboard and no hosted SQL editor:
  ```bash
  ssh deploy@135.181.207.204
  set -a; source ~/.seed-staging.env; set +a; psql "$STAGING_DATABASE_URL"
  ```
