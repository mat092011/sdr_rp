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

Staging is a full parallel stack on the prod server: its own Supabase project, its own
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
   The workflow auto-applies that branch's `supabase/migrations/*` to the staging DB, then
   rebuilds the frontend + gateway on the server and reloads `gateway-staging`.

   **Switching to a branch with divergent migrations?** Add `-f reset=true` to rebuild the
   staging DB from scratch (drop schema objects, replay this branch's migrations, reseed from
   prod). Incremental deploys share one linear migration history, so a reused/out-of-order
   migration number from another branch otherwise errors or is silently skipped. `reset=true`
   wipes staging data (including other consultants' test data), so use it deliberately:
   ```bash
   gh workflow run deploy-staging.yml -f branch="$(git rev-parse --abbrev-ref HEAD)" -f reset=true
   ```

3. Watch it finish:
   ```bash
   sleep 3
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
- If the deploy's migration step fails with a connection error, the free-tier staging
  Supabase project has auto-paused after inactivity — unpause it in the Supabase dashboard
  and re-run.
