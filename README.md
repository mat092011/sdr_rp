# sdr_rp — AI Sales Platform

Multi-tenant B2B sales enablement: cold email generation, prospect research, call simulator, AI coaching. See `CLAUDE.md` for full architecture and conventions.

---

## Quick links

- **Production**: https://neurobound.tech
- **Gateway API**: https://api.neurobound.tech
- **Database**: self-hosted PostgreSQL 17 on the app server (`sdr_prod`, localhost only)
- **Repo**: https://github.com/mat092011/sdr_rp

### Outreach handoff

The default five-email Generate result includes **Preload in Outreach**. When a
prospect email is supplied, the button opens the connected Outreach import page
with the sequence encoded in the URL fragment. Outreach matches that email to
an existing CSV-imported contact and creates review-and-send drafts; Neurobound
does not receive Outreach credentials or send the emails itself.

---

## Local development

### Prerequisites
- Bun >= 1.2
- Docker (runs the local PostgreSQL 17 from `compose.yml`)

### Setup
```bash
# Clone
git clone git@github.com:mat092011/sdr_rp.git
cd sdr_rp

# Install workspaces
bun install

# Copy env templates, start Postgres, apply migrations + seed, run both apps
bun run init-setup-launch

# Then create a login for yourself (reads .env.local)
bun run local:admin
```

`init-setup-launch` copies `gateway/.env.example` → `gateway/.env` (whose `DATABASE_URL`
already points at the compose database) and the frontend equivalent, brings up the
`postgres` service, resets the schema, and starts gateway + frontend together.

### Day-to-day
```bash
bun run dev:gateway        # gateway on :3001, Bun watch
bun run dev:frontend       # frontend on :5173, vite
bun run lint
bun run typecheck
bun run build
bun run db:up              # start the local Postgres container
bun run db:migrate         # apply pending migrations
bun run db:reset           # drop schema public + replay all migrations + seed
bun run local:admin        # create/reset the local super-admin from .env.local
```

`db:reset` refuses to run against anything but `localhost`/`127.0.0.1`, and against
`NODE_ENV=production`, so it cannot be pointed at a deployed database by accident.

### Marketing pages are prerendered (SEO / GEO)

`bun run build` in `frontend/` runs four steps, not one:

```
tsc && vite build && vite build --ssr src/entry-server.tsx --outDir dist-ssr && bun scripts/prerender.ts
```

The last step renders every route in `MARKETING_ROUTES` to static HTML for all four languages —
currently `/`, `/platform`, `/pricing`, `/contact`, `/privacy`, `/cookies`, `/demo`, so 28 files —
so crawlers that do not run JavaScript (GPTBot, ClaudeBot, PerplexityBot, and Google on its first
pass) get the real copy instead of an empty `<div id="root">`.

- **URLs.** English is unprefixed (`/pricing`); the other languages live under a path prefix
  (`/de/pricing`). `src/i18n/routing.ts` is the single source of truth and is used by the router,
  the landing links, the sitemap and the prerender script alike. A translation with no URL of its
  own cannot be indexed, which is why the language is in the path rather than only in `localStorage`.
- **Metadata and JSON-LD** are generated from the landing translations by `src/seo/meta.ts`, so
  prices, features and FAQs in the markup cannot drift from the visible page. `<Seo>` reapplies the
  same output after a client-side navigation.
- **Outputs.** `dist/app.html` (the SPA shell, `noindex`, Caddy's fallback for app routes),
  `dist/sitemap.xml` and `dist/llms.txt`. `robots.txt` is static in `public/`.
- **Open Graph images** are committed under `public/og/` and are not part of the build. Regenerate
  them after a headline change:
  ```bash
  bun scripts/build-og.ts                       # writes og-src/*.html (1200x630)
  agent-browser set viewport 1200 630
  agent-browser open "file:///$(pwd -W)/og-src/home-en.html"
  agent-browser screenshot "$(pwd -W)/public/og/home-en.png"   # repeat per card
  ```
  A headless browser is used deliberately: it keeps an image-rasterising dependency out of
  `package.json` for 13 files that change a couple of times a year.

After changing the marketing URLs or copy, resubmit `sitemap.xml` in Google Search Console.

### Local quirks

- **AI env-key fallback needs an opt-in per tenant.** The gateway resolves tenant-stored AI keys
  first and only falls back to the platform key / `AI_*` env keys when the tenant's
  `settings.features.usePlatformAiKey` is `true`. A fresh local tenant without that flag gets the
  expected "No API key for provider" error — set the flag on your test tenant instead of
  hardcoding keys.

---

## Production deployment

### Infrastructure

| Component | Detail |
|---|---|
| Host | Hetzner Cloud CPX22 (2 vCPU, 4 GB RAM, 80 GB disk) |
| Region | Helsinki (`hel1`) |
| OS | Ubuntu 24.04 LTS |
| Public IPv4 | `135.181.207.204` |
| Public IPv6 | `2a01:4f9:c014:cc9e::/64` |
| Domain | `neurobound.tech` (registered via Vercel) |
| Reverse proxy | Caddy 2 (auto Let's Encrypt SSL) |
| Process manager | PM2 (gateway daemon, boot-persistent) |
| App user | `deploy` (sudo, passwordless) |
| Database | Self-hosted PostgreSQL 17 (`sdr_prod` + `sdr_staging` in one cluster, localhost only) |
| Auth / email | Better Auth (session cookies) + Resend |

### DNS records (on Vercel)

| Type | Name | Value |
|------|------|-------|
| A | `@` | `135.181.207.204` |
| A | `api` | `135.181.207.204` |
| A | `www` | `135.181.207.204` |
| AAAA | `@` | `2a01:4f9:c014:cc9e::1` |
| AAAA | `api` | `2a01:4f9:c014:cc9e::1` |

### Server access

```bash
ssh deploy@135.181.207.204
```

SSH key auth only (no password). Root login disabled. Key generation:

```bash
ssh-keygen -t ed25519 -C "your-email"
# Add ~/.ssh/id_ed25519.pub contents to /home/deploy/.ssh/authorized_keys on server
```

### Server file layout

```
/home/deploy/sdr_rp/             # cloned repo
├── frontend/dist/               # built static assets + prerendered pages (Caddy serves)
├── gateway/dist/server.js       # built gateway (PM2 runs)
├── gateway/.env                 # production secrets (chmod 600)
└── frontend/.env                # frontend public vars

/etc/caddy/Caddyfile             # reverse proxy config
/home/deploy/.pm2/               # PM2 state, logs
```

### Caddyfile (`/etc/caddy/Caddyfile`)

```caddy
{
    email powerfullwindlegacy@gmail.com
}

neurobound.tech {
    root * /home/deploy/sdr_rp/frontend/dist
    encode gzip zstd
    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "strict-origin-when-cross-origin"
        -Server
    }

    # Static audio assets must 404 when missing — the SPA fallback would return
    # index.html (200 text/html) and surface as an audio-decode error instead.
    @fillers path /fillers/*
    handle @fillers {
        file_server
    }

    # The marketing pages are prerendered to directory indexes (dist/pricing/index.html,
    # dist/de/pricing/index.html, …). `app.html` — not `index.html` — is the SPA
    # fallback, so /dashboard is never served the landing page's markup.
    handle {
        try_files {path} {path}/index.html /app.html
        file_server
    }

    # Prerendered HTML must revalidate or a deploy's new copy stays invisible;
    # hashed assets never change under the same name.
    @html path / *.html */
    header @html Cache-Control "public, max-age=0, must-revalidate"
    header /assets/* Cache-Control "public, max-age=31536000, immutable"
}

www.neurobound.tech {
    redir https://neurobound.tech{uri} permanent
}

api.neurobound.tech {
    reverse_proxy 127.0.0.1:3001 {
        header_up X-Real-IP {remote_host}
        header_up X-Forwarded-For {remote_host}
    }
}
```

---

## Auto-deploy (GitHub Actions)

Push to `main` → `.github/workflows/deploy.yml` runs → SSH to server → pull, install,
**apply migrations**, build, restart.

Migrations run on the server (`bun scripts/migrate.ts`, reading `PROD_DATABASE_URL` from
`~/.pg-prod.env`) because the database listens on localhost only — no DB credential lives in
GitHub. They run *before* the build, so a failing migration aborts the deploy with the
previous release still serving.

> **First Bun cutover:** `pm2 restart` keeps the existing interpreter. On the first deploy after this migration, connect by SSH and run `pm2 delete gateway && pm2 start gateway/ecosystem.config.cjs && pm2 save` once.

### Required GitHub secrets

Set at https://github.com/mat092011/sdr_rp/settings/secrets/actions

| Secret | Value |
|--------|-------|
| `SSH_HOST` | `135.181.207.204` |
| `SSH_USER` | `deploy` |
| `SSH_KNOWN_HOSTS` | output of `ssh-keyscan -t ed25519 135.181.207.204` |
| `SSH_PRIVATE_KEY` | OpenSSH ed25519 private key (public part in `/home/deploy/.ssh/authorized_keys`) |

### Manual deploy fallback

```bash
ssh deploy@135.181.207.204
cd ~/sdr_rp
git pull
bun install --frozen-lockfile
bun run build
pm2 startOrReload gateway/ecosystem.config.cjs --update-env
curl http://localhost:3001/health
```

### Rollback

```bash
ssh deploy@135.181.207.204
cd ~/sdr_rp
git reset --hard <previous-commit-sha>
bun install --frozen-lockfile
bun run build
pm2 startOrReload gateway/ecosystem.config.cjs --update-env
```

---

## Staging environment

A parallel stack on the **same server** lets consultants test branches — including all AI
features — before merging to `main`. Prod is never touched: separate checkout, separate PM2
app, separate database, additive-only Caddy blocks.

| | Production | Staging |
|---|---|---|
| Frontend URL | `https://neurobound.tech` | `https://staging.neurobound.tech` (basic auth: `user` / `neurobound123`) |
| API URL | `https://api.neurobound.tech` | `https://api-staging.neurobound.tech` |
| Server checkout | `/home/deploy/sdr_rp` | `/home/deploy/sdr_rp-staging` |
| PM2 app | `gateway` (:3001) | `gateway-staging` (:3002) |
| Database | `sdr_prod` | `sdr_staging` (same cluster, separate role) |
| Session cookie prefix | `nb` | `nb-staging` (must differ — both are scoped to `.neurobound.tech`) |
| Deploy trigger | push to `main` | `gh workflow run deploy-staging.yml -f branch=<branch>` |

### Deploying a branch to staging

```bash
git push -u origin <branch>
gh workflow run deploy-staging.yml -f branch=<branch>
```

The `deploy-staging.yml` workflow SSHes to the server, checks out the requested branch into
`~/sdr_rp-staging`, `bun install`, applies **that branch's** `db/migrations/*` to the staging
DB (`bun scripts/migrate.ts`, reading `STAGING_DATABASE_URL` from `~/.seed-staging.env`), then
`bun run build` and reloads `gateway-staging`. Migrations run on the server rather than the
runner because the database listens on localhost only, which also means no DB URL lives in
GitHub secrets. Claude Code users can just say "deploy to staging" (see the `deploy-staging`
skill).

### Divergent migrations across branches (`reset=true`)

Staging is one shared database with one linear migration history, but feature branches don't
share history. `scripts/migrate.ts` records a sha256 per applied file, so a branch that reuses
an already-applied migration number with different content fails loudly with a checksum
mismatch rather than silently skipping it. When moving staging between branches whose
migrations diverge, deploy with reset:

```bash
gh workflow run deploy-staging.yml -f branch=<branch> -f reset=true
```

`reset=true` runs `scripts/reset-staging-db.sh` on the server: `migrate.ts --reset` drops and
recreates schema `public` (taking the migration history with it), replays the branch's
migrations from scratch, and reseeds from prod. This wipes all staging data (including other
consultants' test data), so use it deliberately. Day-to-day, keep incremental deploys and only
finalise migration numbers when a branch merges to `main`.

### Seeding staging data from prod

Data is copied on demand, not automatically:

```bash
ssh deploy@135.181.207.204 'bash ~/sdr_rp-staging/scripts/seed-staging-from-prod.sh'
```

Copies `auth_user` + `auth_account` (so prod logins work on staging) and all other `public.*`
data **except** AI credential tables (`tenant_ai_provider_credentials`, `tenant_ai_keys` — the
staging gateway has its own `ENCRYPTION_KEY`, so prod ciphertext can't be decrypted) and usage
logs. Sessions and verification tokens are deliberately not copied: they are signed with each
environment's own `BETTER_AUTH_SECRET`. Every tenant is then flipped to
`usePlatformAiKey = true` so AI runs on the shared platform key in the staging gateway `.env`.
The script reads `PROD_DATABASE_URL` / `STAGING_DATABASE_URL` from `~/.seed-staging.env` and
refuses to run if the target looks like prod.

### Staging Caddy blocks (`/etc/caddy/Caddyfile`)

```
staging.neurobound.tech {
	root * /home/deploy/sdr_rp-staging/frontend/dist
	encode gzip
	basic_auth {
		user <bcrypt-hash-of-neurobound123>
	}
	handle {
		try_files {path} {path}/index.html /app.html
		file_server
	}
}

api-staging.neurobound.tech {
	reverse_proxy 127.0.0.1:3002
}
```

Generate the hash with `caddy hash-password --plaintext 'neurobound123'`. Basic auth gates the
frontend only; the API host is separate so gateway calls (which carry the session cookie) are
unaffected.

### One-time staging setup checklist

1. **Database**: `CREATE DATABASE sdr_staging` + role `sdr_staging_app` in the same cluster as
   prod (see "Database" below).
2. **DNS (Vercel)**: A records `staging.neurobound.tech` and `api-staging.neurobound.tech` →
   `135.181.207.204`.
3. **Server**: `git clone` into `~/sdr_rp-staging`; install `postgresql-client-17`; add a 2 GB
   swapfile; create `~/.seed-staging.env` (chmod 600) with `PROD_DATABASE_URL` and
   `STAGING_DATABASE_URL` (used by both the seed script and the deploy workflow's migration
   step); write `gateway/.env` (own `ENCRYPTION_KEY` and `BETTER_AUTH_SECRET`, `PORT=3002`,
   `AUTH_COOKIE_PREFIX=nb-staging`, `BETTER_AUTH_URL=https://api-staging.neurobound.tech`,
   `UPLOADS_DIR=/home/deploy/sdr-uploads-staging`,
   `CORS_ORIGIN`/`FRONTEND_URL=https://staging.neurobound.tech`) and `frontend/.env`.
4. **Caddy**: append the two blocks above; `sudo systemctl reload caddy`. Generate the
   basic-auth hash with `caddy hash-password --plaintext 'neurobound123'`.
5. **Aggregation timer**: `sudo systemctl enable --now sdr-usage-aggregate@sdr_staging.timer`.
6. First deploy: `gh workflow run deploy-staging.yml -f branch=main`, then run the seed script.

No extra GitHub secret is required — the deploy workflow reuses the existing `SSH_*` secrets
and reads the staging DB URL from `~/.seed-staging.env` on the server.

> **`AUTH_COOKIE_PREFIX` must differ between environments.** Both frontends live under
> `neurobound.tech` and the session cookie is scoped to that shared parent, so an identical
> prefix means a staging login silently replaces the prod session in the same browser.

---

## Common operations

### Gateway

```bash
pm2 list                          # process state
pm2 logs gateway                  # live logs (Ctrl+C to exit)
pm2 logs gateway --lines 100 --nostream    # last 100 lines
pm2 startOrReload gateway/ecosystem.config.cjs --update-env # reload with Bun
pm2 stop gateway                  # stop
pm2 start gateway/ecosystem.config.cjs # start with Bun
pm2 monit                         # CPU/mem dashboard
pm2 save                          # persist current state across reboots
```

### Caddy

```bash
sudo systemctl status caddy
sudo systemctl reload caddy       # apply Caddyfile changes
sudo journalctl -u caddy -f       # live logs
sudo caddy validate --config /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile
```

### Firewall

```bash
sudo ufw status verbose
sudo ufw allow <port>/tcp
sudo ufw delete allow <port>/tcp
sudo ufw reload
```

### Fail2ban

```bash
sudo fail2ban-client status
sudo fail2ban-client status sshd  # banned IPs
sudo fail2ban-client set sshd unbanip <ip>
```

### System

```bash
htop                              # live process viewer (q to quit)
df -h                             # disk usage
free -h                           # RAM
sudo apt update && sudo apt upgrade -y
sudo reboot
```

### Become root in SSH session

```bash
sudo -i
```

---

## Database

PostgreSQL 17, self-hosted on the app server. One cluster, two databases (`sdr_prod`,
`sdr_staging`), each with its own login role. It listens on localhost only — reach it by SSH,
never over the network.

| | Value |
|---|---|
| Version | PostgreSQL 17 (`pgdg` apt repo) |
| Databases | `sdr_prod`, `sdr_staging` |
| Roles | `sdr_prod_app`, `sdr_staging_app` |
| Tuning | `shared_buffers=768MB`, `max_connections=50` |
| Connection URLs | `~/.pg-prod.env` (`PROD_DATABASE_URL`), `~/.seed-staging.env` |

### Migrations

`db/migrations/*.sql` is the source of truth for the schema. `scripts/migrate.ts` applies them
in filename order inside a transaction each, recording a sha256 per file in
`schema_migrations` — editing an already-applied migration fails loudly instead of drifting.

```bash
# Local
bun run db:migrate                       # apply pending
bun run db:reset                         # drop schema public + replay all + seed

# New migration: add db/migrations/000N_<name>.sql — never edit an applied one.

# Prod (applied automatically by deploy.yml; this is the manual fallback)
ssh deploy@135.181.207.204
cd ~/sdr_rp && set -a && source ~/.pg-prod.env && set +a
DATABASE_URL="$PROD_DATABASE_URL" bun scripts/migrate.ts
```

### Direct SQL access

```bash
ssh deploy@135.181.207.204
sudo -u postgres psql -d sdr_prod        # superuser
# or as the app role:
set -a; source ~/.pg-prod.env; set +a; psql "$PROD_DATABASE_URL"
```

### Usage aggregation

`public.aggregate_usage_hourly()` rolls `usage_events` into `usage_daily`, which the demo
quota checks read. It is driven by a systemd timer per database, **not** pg_cron —
`cron.database_name` is cluster-wide, so pg_cron could only ever serve one of the two
databases.

```bash
systemctl list-timers 'sdr-usage-aggregate*'
sudo systemctl start sdr-usage-aggregate@sdr_prod.service    # run once, now
journalctl -u 'sdr-usage-aggregate@sdr_prod.service' -n 20
```

Units live at `/etc/systemd/system/sdr-usage-aggregate@.{service,timer}` and run
`psql -d %i -c "SELECT public.aggregate_usage_hourly()"` as the `postgres` user.

### Backups

Nightly `pg_dump` via the `pg-backup.timer` systemd unit → `/var/backups/pg`, 14-day
retention. **On-box only** — an off-box copy is still outstanding.

```bash
systemctl list-timers pg-backup.timer
ls -lh /var/backups/pg
```

### Prompts (separate repo, separate deploy)

Prompts are **not in the database** and the admin UI views are **read-only**. All 42 live in the
[`sdr_rp_prompts`](https://github.com/mat092011/sdr_rp_prompts) repo and ship on their own pipeline:
artifact swap into `/srv/prompts/current` plus `pm2 sendSignal SIGHUP gateway` — no app build, no
restart, ~15 s. There are no per-tenant overrides; every tenant gets the same text.

```bash
# what is live right now
curl -fsS https://api.neurobound.tech/health           # promptsVersion, promptsSource, lastPromptLoad
curl -fsS https://api.neurobound.tech/prompt-contract  # the contract prompts are gated against

# release to staging (from the prompts repo): tag it
git tag v2026.08.02-1 && git push origin v2026.08.02-1

# promote to prod, or roll back to any older tag
gh workflow run prompts.yml --repo mat092011/sdr_rp_prompts -f tag=v2026.08.01-1 -f env=prod

# history
ssh deploy@135.181.207.204 'ls -l /srv/prompts/current; tail /srv/prompts/deploy.log'
```

Never overlap an app deploy with a prompt deploy: the pre-flight compares the contract the gate
validated against with the one running at swap time, and an app restart landing in between is
exactly how staging broke on 2026-08-01 with both runs reporting success.

The gateway validates every artifact against the contract it was compiled with and **refuses one
that does not fit, continuing to serve the previous prompts**. So a "deploy that did nothing" is
usually a rejected artifact — `lastPromptLoad.errors` on `/health` says why.

---

## Environment variables

### Gateway (`gateway/.env`)

```
DATABASE_URL=postgres://sdr_prod_app@localhost/sdr_prod
BETTER_AUTH_SECRET=<openssl rand -hex 32>  # ≥32 chars; changing it invalidates every session
BETTER_AUTH_URL=https://api.neurobound.tech  # gateway's own origin — it mints the email links
AUTH_COOKIE_DOMAIN=.neurobound.tech        # shared parent of app + api subdomains
AUTH_COOKIE_PREFIX=nb                      # MUST differ per environment (staging: nb-staging)
RESEND_API_KEY=<re_… key>                  # unset = invite/reset links are logged, not sent
EMAIL_FROM="Neurobound <noreply@neurobound.tech>"
UPLOADS_DIR=/home/deploy/sdr-uploads       # problem-report screenshots on local disk
ENCRYPTION_KEY=<64-char-hex>             # 32 bytes — hard crash if wrong length
AI_OPENAI_API_KEY=                       # platform fallback (empty = per-tenant only)
AI_TEXT_PROVIDER=openai-compatible
AI_RESEARCH_PROVIDER=openai
AI_TRANSCRIPTION_PROVIDER=openai
AI_TTS_PROVIDER=openai
AI_REALTIME_PROVIDER=openai
AI_OPENAI_COMPATIBLE_BASE_URL=https://api.openai.com/v1
AI_OPENAI_COMPATIBLE_API_KEY=
PORT=3001
NODE_ENV=production
CORS_ORIGIN=https://neurobound.tech
FRONTEND_URL=https://neurobound.tech
```

### Frontend (`frontend/.env`)

```
VITE_GATEWAY_URL=https://api.neurobound.tech
VITE_POSTHOG_KEY=phc_…                       # empty/absent = analytics off entirely
VITE_POSTHOG_HOST=https://eu.i.posthog.com   # EU cloud ingestion host
```

> **`VITE_*` is baked in at build time, not read at runtime.** The deploy runs
> `bun run build` *on the server*, so a variable added to `frontend/.env` after a deploy
> changes nothing until the next one. Set it **before** deploying the code that reads it.
> The file is gitignored and `git reset --hard` leaves untracked files alone, so it
> survives every deploy — set it once.
>
> The PostHog project key is **not a secret**: it is write-only and ships inside the JS
> bundle, readable in devtools. It needs none of the handling `gateway/.env` gets.
>
> Staging (`~/sdr_rp-staging/frontend/.env`) should use a **separate PostHog project**, or
> none at all. Staging is seeded from prod and poked by hand; pointed at the prod project
> it corrupts the numbers it exists to protect.

### Update on server

```bash
ssh deploy@135.181.207.204
nano ~/sdr_rp/gateway/.env
pm2 startOrReload gateway/ecosystem.config.cjs --update-env
```

---

## Secrets rotation

> Edit secrets on the server with `nano`, over your own SSH session — not by piping them
> through a command line, where they land in shell history (and, if an AI assistant is
> driving, in a transcript).
>
> ```bash
> ssh deploy@135.181.207.204
> nano ~/sdr_rp/gateway/.env        # chmod 600
> pm2 startOrReload ~/sdr_rp/gateway/ecosystem.config.cjs --update-env
> ```

### Resend API key

1. Resend dashboard → API Keys → create a new key, revoke the old one.
2. Replace `RESEND_API_KEY` in `gateway/.env`, reload the gateway.
3. Verify: trigger a password reset and check `pm2 logs gateway` for `"msg":"email sent"` —
   `RESEND_API_KEY unset` means the link was only logged, and a 403 means the sending domain
   isn't verified in Resend.

### Better Auth secret

> Rotating `BETTER_AUTH_SECRET` invalidates every session — all users are signed out. It does
> not touch stored passwords.

1. `openssl rand -hex 32`, replace `BETTER_AUTH_SECRET`, reload the gateway.
2. Tell users to sign in again.

### Database role password

```bash
sudo -u postgres psql -c "ALTER ROLE sdr_prod_app WITH PASSWORD '<new>'"
# then update DATABASE_URL in gateway/.env and PROD_DATABASE_URL in ~/.pg-prod.env
```

### Gateway encryption key

> Risky — re-encrypts all encrypted tenant credential rows. Only do if leaked.

1. Generate new: `openssl rand -hex 32`
2. Decrypt all rows with old key, re-encrypt with new (write migration script)
3. Update `gateway/.env` `ENCRYPTION_KEY`
4. `pm2 startOrReload gateway/ecosystem.config.cjs --update-env`

### Root password (Hetzner)
Hetzner Console → server → Actions → Reset Root Password. Email-delivered.

### GitHub deploy key
Repo → Settings → Deploy Keys → delete + add new. Update `/home/deploy/.ssh/github_deploy` on server.

### GitHub Actions SSH key
1. Regenerate keypair: `ssh-keygen -t ed25519 -f /tmp/new_key -N ""`
2. Add public key to `/home/deploy/.ssh/authorized_keys`
3. Remove old line from `authorized_keys`
4. Update `SSH_PRIVATE_KEY` GitHub secret

---

## Knowledge graph (graphify)

The repo has a code knowledge graph in `graphify-out/` (git-ignored). Refresh it after
code changes — AST-only, no API cost:

```bash
python -m graphify update .      # the `graphify` bin is not on PATH here
```

Rebuilds `graph.json`, `graph.html`, and `GRAPH_REPORT.md`. For doc/paper/image changes use
`/graphify --update` in the AI assistant instead.

---

## Troubleshooting

### Frontend returns 403
Caddy can't traverse home dir. Fix:
```bash
sudo chmod o+x /home/deploy /home/deploy/sdr_rp /home/deploy/sdr_rp/frontend
sudo chmod -R o+rX /home/deploy/sdr_rp/frontend/dist
```

### `Permission denied (publickey)` on SSH
```bash
# Clear stale host key if server was rebuilt
ssh-keygen -R 135.181.207.204
# Verify your public key is in /home/deploy/.ssh/authorized_keys on server
```

### Gateway crashes on start
```bash
pm2 logs gateway --lines 50 --nostream
# Most common: ENCRYPTION_KEY length wrong (must be 64 hex chars = 32 bytes)
# Or: BETTER_AUTH_SECRET shorter than 32 chars, or DATABASE_URL unreachable
```

### Build fails — merge conflict markers in source
```bash
git grep '<<<<<<<'
# Resolve, commit, push
```

### Build fails — stray `.js` files next to `.tsx`
`frontend/tsconfig.json` should have `"noEmit": true`. If not, tsc emits JS during build:
```bash
cd ~/sdr_rp && git checkout -- . && git clean -fd
```

### `usage_events_event_type_check` constraint violation
App emitting an event_type value not in the CHECK constraint. Check the allowed list in `db/migrations/0000_baseline.sql` vs `usageService.track()` callers. Add new values via a new migration, don't modify an applied one.

### Health endpoint slow / 500
```bash
pm2 logs gateway          # see actual error
# Often a database issue — check the server is up and the role can connect:
sudo systemctl status postgresql
set -a; source ~/.pg-prod.env; set +a; psql "$PROD_DATABASE_URL" -c 'select 1'
```

### Everyone is logged out / 401 on every route
`BETTER_AUTH_SECRET` changed, or `AUTH_COOKIE_PREFIX` / `AUTH_COOKIE_DOMAIN` was edited.
Sessions are cookie-based — any of those three invalidates existing cookies. Signing in again
is the fix; passwords are unaffected.

### Let's Encrypt rate limit
Caddy caches certs. If hitting limit (5 certs per domain per week):
```bash
sudo ls -la /var/lib/caddy/.local/share/caddy/certificates/
# Wait, or use --staging endpoint for testing
```

### Disk full
```bash
df -h
sudo journalctl --vacuum-time=7d        # clean old systemd logs
pm2 flush                                # clean PM2 logs
docker system prune -af                  # only if Docker is installed
sudo apt clean
```

---

## Backups & recovery

### Hetzner snapshots
Server → Snapshots → Create Snapshot. Manual or via API. ~€0.0119/GB/month.

### Hetzner backups (paid)
Enable via server → Backups → ~20% of server price. Daily snapshots, 7-day retention.

### Database backups
Nightly `pg_dump` per database via the `pg-backup.timer` systemd unit → `/var/backups/pg`,
14-day retention. **On-box only** — an off-box copy is still outstanding, so a lost server
means lost dumps.

```bash
ls -lh /var/backups/pg
# restore into a scratch database first, never straight over a live one
createdb -U postgres sdr_restore_check
psql -U postgres -d sdr_restore_check -f /var/backups/pg/<dump>.sql
```

### Code
Repo on GitHub. Always pull from `origin/main`. Server is **not** disposable any more — it
holds the database and the uploaded screenshots (`/home/deploy/sdr-uploads`).

### Disaster recovery (full rebuild)
1. New Hetzner server, Ubuntu 24.04, attach SSH key
2. Follow "Server bootstrap" section below
3. Install PostgreSQL 17, recreate the databases/roles, restore the latest dump
4. Restore `/home/deploy/sdr-uploads`
5. Restore Vaultwarden from `/var/backups/vaultwarden` (see below)
6. Update DNS A records to new IP

---

## Password manager (Vaultwarden)

Team credential store at **https://vault.neurobound.tech**. Bitwarden-compatible, so the official
browser extensions, mobile apps and `bw` CLI work — point them at that server URL before entering
an email. Unrelated to the app: it shares only the host, Caddy and the Resend account.

| | |
|---|---|
| Runtime | Docker (`vaultwarden/server:latest`), the **only** containerized service on this box |
| Stack dir | `/home/deploy/vaultwarden/` — `compose.yml`, `.env` (chmod 600), `data/` (SQLite) |
| Port | `127.0.0.1:8222` → container `:80`. Loopback only; ufw stays 22/80/443 |
| Signups | Disabled. Invite-only from the organization page (email via Resend SMTP) |
| Backups | `vaultwarden-backup.timer`, nightly 03:40 → `/var/backups/vaultwarden`, 14-day retention |
| fail2ban | Jails `vaultwarden` (5 failed logins/h) and `vaultwarden-admin` (3 bad tokens/h) |

```bash
cd /home/deploy/vaultwarden
sudo docker compose logs -f              # live logs
sudo docker compose pull && sudo docker compose up -d    # monthly update
sudo docker compose restart              # after editing .env
```

Traps, all of which have already bitten once:

- **Compose interpolates `$` inside `env_file`.** The Argon2 `ADMIN_TOKEN` hash must be stored with
  every `$` doubled (`$$`) or it silently arrives truncated in the container. Verify a change with
  `sudo docker exec vaultwarden printenv ADMIN_TOKEN | wc -c` — not by reading the file.
- **`data/config.json` overrides `.env`.** Anything saved through `/admin` lands there and wins from
  then on, so a later `.env` edit looks like it did nothing. Prefer `.env`.
- **`data/rsa_key.pem` is not regenerable** — losing it invalidates every session and 2FA
  registration. It is in the nightly tarball; that is the reason the tarball exists.
- **The admin panel is disabled** — `ADMIN_TOKEN` is commented out in `.env`, so `/admin` and every
  `/admin/*` data endpoint 404. It is the only surface reachable without an account, and nothing in
  normal operation needs it: org invites run on `INVITATIONS_ALLOWED=true`. To re-enable
  temporarily, mint a *fresh* token (never reuse an old one) and restart:
  ```bash
  openssl rand -base64 36 | tr -d '\n' > /tmp/t
  argon2 "$(openssl rand -base64 32)" -e -id -k 65540 -t 3 -p 4 < /tmp/t   # hash → .env, doubling every $
  ```
- Backups are **on-box only**, same outstanding gap as the `pg_dump`s — and this is credential data.

Restore: untar into a fresh `data/`, `docker compose up -d`. Drill it before trusting it.

---

## Server bootstrap (rebuild from scratch)

```bash
# As root (initial SSH from web console)
adduser deploy
usermod -aG sudo deploy
echo "deploy ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/deploy
chmod 440 /etc/sudoers.d/deploy
mkdir -p /home/deploy/.ssh
cp /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy /home/deploy/.ssh
chmod 700 /home/deploy/.ssh
chmod 600 /home/deploy/.ssh/authorized_keys

# Harden SSH
sed -i 's/^#*PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
sed -i 's/^#*PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl restart ssh

# Firewall
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

apt update && apt upgrade -y
apt install -y curl git ufw fail2ban ca-certificates gnupg lsb-release build-essential
systemctl enable fail2ban && systemctl start fail2ban

# PostgreSQL 17 (pgdg repo) — listens on localhost only, never opened in ufw
install -d /usr/share/postgresql-common/pgdg
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc \
  -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] \
https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \
  > /etc/apt/sources.list.d/pgdg.list
apt update && apt install -y postgresql-17 postgresql-client-17
# Tune for a 4 GB box, then restart
sudo -u postgres psql -c "ALTER SYSTEM SET shared_buffers = '768MB'"
sudo -u postgres psql -c "ALTER SYSTEM SET max_connections = 50"
systemctl restart postgresql

# One database + login role per environment
sudo -u postgres psql <<'SQL'
CREATE ROLE sdr_prod_app LOGIN PASSWORD 'change-me';
CREATE DATABASE sdr_prod OWNER sdr_prod_app;
SQL

# As deploy user
su - deploy
curl -fsSL https://bun.sh/install | bash
export BUN_INSTALL="$HOME/.bun"
export PATH="$BUN_INSTALL/bin:$PATH"
bun add -g pm2

sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy

# GitHub deploy key
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N "" -C "deploy-key-neurobound-tech"
# Add ~/.ssh/github_deploy.pub to https://github.com/mat092011/sdr_rp/settings/keys
cat > ~/.ssh/config <<EOF
Host github.com
  HostName github.com
  User git
  IdentityFile ~/.ssh/github_deploy
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh-keyscan -H github.com >> ~/.ssh/known_hosts

# Clone + build
cd ~
git clone git@github.com:mat092011/sdr_rp.git
cd sdr_rp
# Create gateway/.env and frontend/.env (see env section above)
bun install --frozen-lockfile
bun run build

# Start gateway
pm2 start gateway/ecosystem.config.cjs
pm2 save
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u deploy --hp /home/deploy

# Caddy
sudo nano /etc/caddy/Caddyfile      # paste config from "Caddyfile" section above
sudo systemctl reload caddy

# Permissions for Caddy to serve frontend
sudo chmod o+x /home/deploy /home/deploy/sdr_rp /home/deploy/sdr_rp/frontend
sudo chmod -R o+rX /home/deploy/sdr_rp/frontend/dist
```

---

## Monitoring

### Logs
- Gateway: `pm2 logs gateway`
- Caddy: `sudo journalctl -u caddy -f`
- System: `sudo journalctl -f`
- Fail2ban: `sudo fail2ban-client status sshd`

### Log rotation
PM2 logs auto-grow without rotation. Install:
```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

### Metrics
- Hetzner Console → server → Graphs (CPU, RAM, disk, traffic)
- `htop`, `iotop`, `nethogs`
- `sudo -u postgres psql -c "SELECT datname, numbackends, xact_commit FROM pg_stat_database WHERE datname LIKE 'sdr_%'"`

### Uptime monitoring (recommended, not yet set up)
Free external check: https://uptimerobot.com or https://www.betterstack.com — point at `https://api.neurobound.tech/health`.

---

## Scaling notes

| Tier | Server | When |
|------|--------|------|
| CPX22 (current) | 2 vCPU / 4 GB | up to ~50 active users |
| CPX32 | 4 vCPU / 8 GB | 50–200 active users |
| CPX42 | 8 vCPU / 16 GB | 200+ active users |
| Multi-server | Load balancer + 2× CPX32 | high availability |

### Frontend bundle size
Current ~1.35 MB. To shrink:
- Code-split admin routes (`React.lazy()`)
- Lazy-load train simulator audio code
- Split vendor chunks via `vite.config.ts` `build.rollupOptions.output.manualChunks`

---

## Architecture & conventions

See [`CLAUDE.md`](./CLAUDE.md) for:
- Full schema
- Multi-tenancy model (gateway-enforced `tenant_id` scoping)
- Gateway request lifecycle (session → tenant → guards)
- AI provider abstraction
- Train prompts system
- Error format and HTTP codes

---

## Useful URLs

- Production app: https://neurobound.tech
- API health: https://api.neurobound.tech/health
- GitHub: https://github.com/mat092011/sdr_rp
- GitHub Actions: https://github.com/mat092011/sdr_rp/actions
- Repo secrets: https://github.com/mat092011/sdr_rp/settings/secrets/actions
- Deploy keys: https://github.com/mat092011/sdr_rp/settings/keys
- Resend dashboard: https://resend.com/emails
- Hetzner Console: https://console.hetzner.cloud
- Vercel DNS: https://vercel.com/dashboard/domains
