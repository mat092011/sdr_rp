# sdr_rp — AI Sales Platform

Multi-tenant B2B sales enablement: cold email generation, prospect research, call simulator, AI coaching. See `CLAUDE.md` for full architecture and conventions.

---

## Quick links

- **Production**: https://neurobound.tech
- **Gateway API**: https://api.neurobound.tech
- **Supabase project**: `lxpjkfjufpybvdixcwrg` (West EU, Ireland)
- **Repo**: https://github.com/mat092011/sdr_rp

### Outreach handoff

An Outreach contact can open Neurobound Research through a URL-fragment deep
link. Research preloads the contact name and company without putting contact
data in server logs, then preserves the CSV-owned email and title when the user
chooses a signal for Generate.

The default five-email Generate result includes **Preload in Outreach**. When a
prospect email is supplied, the button opens the connected Outreach import page
with the sequence encoded in the URL fragment. Outreach matches that email to
an existing CSV-imported contact and creates review-and-send drafts; Neurobound
does not receive Outreach credentials or send the emails itself.

---

## Local development

### Prerequisites
- Bun >= 1.2
- Supabase CLI (`scoop install supabase`)
- Docker (for local Supabase)

### Setup
```bash
# Clone
git clone git@github.com:mat092011/sdr_rp.git
cd sdr_rp

# Install workspaces
bun install

# Copy env templates
cp gateway/.env.example gateway/.env
cp frontend/.env.example frontend/.env
# Fill in values (local Supabase URL is http://127.0.0.1:54321)

# Start local Supabase + reset DB
bun run supabase:start
bun run supabase:reset

# Run gateway + frontend together
bun run init-setup-launch
```

### Day-to-day
```bash
bun run dev:gateway        # gateway on :3001, Bun watch
bun run dev:frontend       # frontend on :5173, vite
bun run lint
bun run typecheck
bun run build
bun run supabase:status
bun run supabase:reset     # wipe + reapply migrations + seed
bun run local:admin        # create/reset the local super-admin from .env.local
```

### Local quirks after `supabase db reset`

- **`service_role` may lack DML grants on `public` tables** after a reset, which surfaces as
  gateway "permission denied" errors on inserts. Fix via psql until a grants migration exists:
  ```sql
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
  ```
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
| Database | Supabase Cloud (managed) |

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
├── frontend/dist/               # built static assets (Caddy serves)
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

    handle {
        try_files {path} /index.html
        file_server
    }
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

Push to `main` → `.github/workflows/deploy.yml` runs → SSH to server → pull, install, build, restart.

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
app, separate Supabase project, additive-only Caddy blocks.

| | Production | Staging |
|---|---|---|
| Frontend URL | `https://neurobound.tech` | `https://staging.neurobound.tech` (basic auth: `user` / `neurobound123`) |
| API URL | `https://api.neurobound.tech` | `https://api-staging.neurobound.tech` |
| Server checkout | `/home/deploy/sdr_rp` | `/home/deploy/sdr_rp-staging` |
| PM2 app | `gateway` (:3001) | `gateway-staging` (:3002) |
| Supabase project | `lxpjkfjufpybvdixcwrg` | separate free-tier project |
| Deploy trigger | push to `main` | `gh workflow run deploy-staging.yml -f branch=<branch>` |

### Deploying a branch to staging

```bash
git push -u origin <branch>
gh workflow run deploy-staging.yml -f branch=<branch>
```

The `deploy-staging.yml` workflow SSHes to the server, checks out the requested branch into
`~/sdr_rp-staging`, `bun install`, applies **that branch's** `supabase/migrations/*` to the
staging DB (`supabase db push`, reading `STAGING_DB_URL` from `~/.seed-staging.env`), then
`bun run build` and reloads `gateway-staging`. Migrations run on the server rather than the
runner because the staging DB is reachable only over IPv6 (GitHub runners have none), which
also means no DB URL lives in GitHub secrets. Claude Code users can just say "deploy to
staging" (see the `deploy-staging` skill).

### Divergent migrations across branches (`reset=true`)

Staging is one shared database with one linear migration history, but feature branches don't
share history. Incremental `db push` from branch B works only if B contains every migration
already applied to staging. If B is missing a migration another branch applied, push errors
(remote version not found locally); if B reuses an already-applied migration number with
different content, that migration is **silently skipped**. So when moving staging between
branches whose migrations diverge, deploy with reset:

```bash
gh workflow run deploy-staging.yml -f branch=<branch> -f reset=true
```

`reset=true` runs `scripts/reset-staging-db.sh` on the server: it drops every object inside
the `public` schema (keeping the schema itself so Supabase's default grants survive), clears
the migration history, replays the branch's migrations from scratch, and reseeds from prod.
This wipes all staging data (including other consultants' test data), so use it deliberately.
The `custom_access_token_hook` function is recreated with the same name, so the dashboard
auth-hook toggle stays valid. Day-to-day, keep incremental deploys and only finalise migration
numbers when a branch merges to `main`.

### Seeding staging data from prod

Data is copied on demand, not automatically:

```bash
ssh deploy@135.181.207.204 'bash ~/sdr_rp-staging/scripts/seed-staging-from-prod.sh'
```

Copies `auth.users` + `auth.identities` (so prod logins work on staging) and all `public.*`
data **except** AI credential tables (`tenant_ai_provider_credentials`, `tenant_ai_keys` — the
staging gateway has its own `ENCRYPTION_KEY`, so prod ciphertext can't be decrypted) and usage
logs. Every tenant is then flipped to `usePlatformAiKey = true` so AI runs on the shared
platform key in the staging gateway `.env`. The script reads `PROD_DB_URL` / `STAGING_DB_URL`
(both **session-pooler** strings, port 5432) from `~/.seed-staging.env` and refuses to run if
the target looks like prod.

### Staging Caddy blocks (`/etc/caddy/Caddyfile`)

```
staging.neurobound.tech {
	root * /home/deploy/sdr_rp-staging/frontend/dist
	encode gzip
	basic_auth {
		user <bcrypt-hash-of-neurobound123>
	}
	handle {
		try_files {path} /index.html
		file_server
	}
}

api-staging.neurobound.tech {
	reverse_proxy 127.0.0.1:3002
}
```

Generate the hash with `caddy hash-password --plaintext 'neurobound123'`. Basic auth gates the
frontend only; the API host is separate so gateway calls (which carry a Supabase JWT) are
unaffected.

### One-time staging setup checklist

1. **Supabase**: create a free-tier project; grab the ref, DB password, `sb_publishable_…` /
   `sb_secret_…` keys, and the **session-pooler** connection string (port 5432).
2. In the Supabase dashboard → Authentication → Hooks, enable **Customize Access Token (JWT)
   Claims** → `public.custom_access_token_hook` (required for `tenant_id` / `role` claims;
   without it logins succeed but every gateway call 403s).
3. **DNS (Vercel)**: A records `staging.neurobound.tech` and `api-staging.neurobound.tech` →
   `135.181.207.204`.
4. **Server**: `git clone` into `~/sdr_rp-staging`; install `postgresql-client-17`; add a 2 GB
   swapfile; create `~/.seed-staging.env` (chmod 600) with `PROD_DB_URL` and `STAGING_DB_URL`
   (used by both the seed script and the deploy workflow's migration step — percent-encode any
   `?`/`#` in the password); write `gateway/.env` (own `ENCRYPTION_KEY`, `PORT=3002`, staging
   Supabase keys, `AI_TEXT_PROVIDER=openai` + `AI_OPENAI_API_KEY`,
   `CORS_ORIGIN`/`FRONTEND_URL=https://staging.neurobound.tech`) and `frontend/.env` (staging
   `VITE_*`).
5. **Caddy**: append the two blocks above; `sudo systemctl reload caddy`. Generate the
   basic-auth hash with `caddy hash-password --plaintext 'neurobound123'`.
6. First deploy: `gh workflow run deploy-staging.yml -f branch=main`, then run the seed script.

No extra GitHub secret is required — the deploy workflow reuses the existing `SSH_*` secrets
and reads the staging DB URL from `~/.seed-staging.env` on the server.

> Free-tier Supabase auto-pauses after ~7 idle days; if a staging deploy's migration step
> fails with a connection error, unpause the project in the dashboard and re-run.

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

## Supabase

### Linking project (one-time per machine)

```bash
supabase login
supabase link --project-ref lxpjkfjufpybvdixcwrg
```

### Migrations

```bash
# Check sync state
supabase migration list

# Create new migration
supabase migration new <name>
# Edit supabase/migrations/<timestamp>_<name>.sql

# Apply to remote (production)
supabase db push

# Reset local + reapply all + seed
bun run supabase:reset
```

### Dashboard
https://supabase.com/dashboard/project/lxpjkfjufpybvdixcwrg

### Direct SQL access
```bash
supabase db remote commit       # pull remote schema changes back
```

### Train prompts (live `train_prompts` table)

The call-simulator prompts are edited at runtime (admin UI) and live in the DB, not the
repo migrations. Helper scripts (run from `gateway/`, use `gateway/.env`):

```bash
bun run dump-prompts            # export live rows -> train_prompts.dump.{json,md} (git-ignored)
bun run update-prompts          # DRY RUN — preview edits from scripts/prompt-edits.ts
bun run update-prompts -- --apply   # write edits to live DB
```

`update-prompts` is idempotent (targeted replacements + full-text overwrites from
`scripts/fixtures/*.txt`, also git-ignored). Always `dump-prompts` first — that file is your
backup/rollback.

These scripts only read `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` from the environment, so
the `sb_secret_…` key is a drop-in (no code change). `gateway/.env` points at **local**
Supabase; to dump/edit **production** prompts, pass prod creds inline (the `--env-file=.env`
values don't override vars already set in the shell):

```bash
# from gateway/ — paste the sb_secret_ key blind so it stays out of shell history
read -rs K; echo
SUPABASE_URL=https://lxpjkfjufpybvdixcwrg.supabase.co SUPABASE_SERVICE_ROLE_KEY=$K bun run dump-prompts
unset K
```

---

## Environment variables

### Gateway (`gateway/.env`)

```
SUPABASE_URL=https://lxpjkfjufpybvdixcwrg.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<sb_secret_… key>   # Supabase secret API key (legacy JWT keys disabled)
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
VITE_SUPABASE_URL=https://lxpjkfjufpybvdixcwrg.supabase.co
VITE_SUPABASE_ANON_KEY=<sb_publishable_… key>   # Supabase publishable key — safe to ship to browser
VITE_GATEWAY_URL=https://api.neurobound.tech
```

### Update on server

```bash
ssh deploy@135.181.207.204
nano ~/sdr_rp/gateway/.env
pm2 startOrReload gateway/ecosystem.config.cjs --update-env
```

---

## Secrets rotation

> The project uses Supabase's **new API keys** (`sb_secret_…` for the gateway,
> `sb_publishable_…` for the frontend). Legacy JWT keys (`anon` / `service_role`) are
> **disabled** — don't re-enable them. New keys can be rolled individually with no JWT-secret
> reset and no forced logout, so rotation is zero-downtime: migrate, verify, then revoke the old.

### Supabase secret key (gateway — `sb_secret_…`)

1. Supabase Dashboard → Settings → API Keys → **Create new** secret key (leave the old one live).
2. On the server, replace the value in `gateway/.env` `SUPABASE_SERVICE_ROLE_KEY`
   (the var name stays; the value is the `sb_secret_…` key).
3. `pm2 startOrReload gateway/ecosystem.config.cjs --update-env`
4. Verify, then **revoke** the old secret key in the dashboard.

To avoid the secret touching shell history, set it blind from your laptop:
```bash
read -rs K; echo            # paste the sb_secret_ key, Enter (input hidden)
ssh deploy@<server> "sed -i \"s|^SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=$K|\" ~/sdr_rp/gateway/.env"; unset K
```

### Supabase publishable key (frontend — `sb_publishable_…`)

1. Same place → **Create new** publishable key (it's public, not a secret).
2. Replace `frontend/.env` `VITE_SUPABASE_ANON_KEY` with the `sb_publishable_…` value.
3. `cd ~/sdr_rp/frontend && bun run build` (Caddy serves the rebuilt `dist`; no restart needed).
4. Verify the new key is baked into `dist/assets/*` and the app loads, then revoke the old one.

### Verify a key works / is dead

```bash
# from the server; prints only the HTTP code
SB=https://lxpjkfjufpybvdixcwrg.supabase.co
curl -s -o /dev/null -w "%{http_code}\n" -H "apikey: <key>" -H "Authorization: Bearer <key>" "$SB/rest/v1/tenants?select=id&limit=1"
# 200 = live secret key with RLS-bypass · 401 = dead/invalid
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
# Or: SUPABASE_SERVICE_ROLE_KEY invalid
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
App emitting an event_type value not in CHECK constraint. Check `supabase/migrations/0005_usage_events.sql` allowed list vs `usageService.track()` callers. Add new value via new migration, don't modify existing one.

### Health endpoint slow / 500
```bash
pm2 logs gateway          # see actual error
# Often: Supabase connection issue. Verify SUPABASE_URL reachable from server.
curl -I https://lxpjkfjufpybvdixcwrg.supabase.co
```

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

### Supabase backups
Built-in daily backups (7 days retained on free, 30 on Pro). Dashboard → Database → Backups.

### Code
Repo on GitHub. Always pull from `origin/main`. Server is disposable.

### Disaster recovery (full rebuild)
1. New Hetzner server, Ubuntu 24.04, attach SSH key
2. Follow "Server bootstrap" section below
3. Restore Supabase from backup if needed
4. Update DNS A records to new IP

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
- Supabase Dashboard → Database → Reports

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
- Multi-tenancy model (RLS, JWT tenant_id claim)
- Gateway request lifecycle (auth → tenant → guards)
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
- Supabase project: https://supabase.com/dashboard/project/lxpjkfjufpybvdixcwrg
- Hetzner Console: https://console.hetzner.cloud
- Vercel DNS: https://vercel.com/dashboard/domains
