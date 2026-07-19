# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A multi-tenant, AI-powered B2B sales enablement platform. Tenants (companies/clients) get isolated workspaces where their users can generate cold emails, research prospects, simulate sales calls, and receive AI coaching. A super-admin can provision tenants, toggle demo mode, and monitor all usage.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         FRONTEND                            │
│              React 19 + TypeScript + Vite                   │
│  Auth UI │ Tenant Dashboard │ App (Generate/Research/Train) │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTPS (JWT from Supabase)
┌──────────────────────▼──────────────────────────────────────┐
│                         GATEWAY                             │
│                Bun + Fastify + TypeScript                   │
│  JWT Validation │ Tenant Resolution │ Rate Limiting         │
│  AI Proxy │ Usage Tracking │ Demo Mode Enforcement          │
└──────────┬────────────────────────┬────────────────────────-┘
           │                        │
┌──────────▼──────┐      ┌──────────▼──────────────────────┐
│   AI PROVIDERS  │      │           SUPABASE               │
│ OpenAI / compat │      │  Auth + PostgreSQL + RLS         │
└─────────────────┘      │  Usage Logs + Tenant Data        │
                         └──────────────────────────────────┘
```

**Key principle**: All AI API calls originate from the Gateway server — never from the browser. API keys for AI providers live only in Gateway environment variables.

## Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, TailwindCSS | |
| Gateway | Bun 1.2+, Fastify 5, TypeScript | REST + streaming support |
| Auth | Supabase Auth | JWT, email/password + magic link |
| Database | Supabase PostgreSQL | RLS enforced everywhere |
| AI | OpenAI-compatible Chat Completions + official OpenAI APIs | Gateway only |
| Audio | OpenAI Whisper (STT), OpenAI TTS | Via gateway proxy |
| Monitoring | Supabase tables + pg_cron aggregation | |

## Commands

Package manager is **Bun** (`bun.lock` at the root; workspaces are `frontend` + `gateway`). Use `bun run <script>` for everything below.

```bash
# First-time setup (copies .env.example files, resets DB, starts both servers)
bun run init-setup-launch

# Normal development (separate terminals)
bun run dev:gateway           # :3001, bun --watch
bun run dev:frontend          # :5173, vite

# Testing
cd gateway && bun test test/                # bun test runner; single file: bun test test/chat-resilience.test.ts
cd frontend && bun run test                  # vitest run (single pass)
cd frontend && bun run test:watch            # vitest watch mode

# Quality (runs both workspaces)
bun run lint
bun run typecheck
bun run build

# Supabase
bun run supabase:start
bun run supabase:reset        # applies all migrations + seed
bun run supabase:status
bun run local:admin           # create/reset local super-admin from .env.local

# Prompt management (run from gateway/, requires .env)
bun run dump-prompts     # export DB prompts (train_prompts + ai_prompts) to files
bun run update-prompts   # push prompt file edits back to DB
```

## Database Schema

### Core Tables

```sql
-- Tenants (organizations/clients)
tenants (
  id uuid PK,
  name text,
  slug text UNIQUE,           -- used in subdomain or URL path
  plan text DEFAULT 'demo',   -- 'demo' | 'starter' | 'pro' | 'enterprise'
  is_active boolean,
  demo_expires_at timestamptz, -- null = unlimited
  max_users int DEFAULT 5,
  settings jsonb,             -- theme, feature flags, etc.
  created_at timestamptz
)

-- Users (belong to a tenant)
users (
  id uuid PK,                 -- matches Supabase auth.users.id
  tenant_id uuid FK tenants,
  email text,
  full_name text,
  role text DEFAULT 'user',   -- 'owner' | 'admin' | 'user'
  is_active boolean,
  last_seen_at timestamptz,
  created_at timestamptz
)

-- Usage Events (append-only log, never update)
usage_events (
  id uuid PK,
  tenant_id uuid FK tenants,
  user_id uuid FK users,
  event_type text,            -- 'email_generated' | 'signal_researched' | 'call_started' | 'call_completed' | 'token_used'
  feature text,               -- 'generate' | 'research' | 'train'
  tokens_in int DEFAULT 0,
  tokens_out int DEFAULT 0,
  ai_provider text,
  ai_model text,
  metadata jsonb,
  created_at timestamptz
)

-- Usage Aggregates (refreshed hourly via pg_cron)
usage_daily (
  tenant_id uuid,
  date date,
  emails_generated int,
  signals_researched int,
  calls_completed int,
  tokens_in bigint,
  tokens_out bigint,
  active_users int,
  PRIMARY KEY (tenant_id, date)
)

-- Tenant AI provider keys (encrypted at rest)
tenant_ai_provider_credentials (
  id uuid PK,
  tenant_id uuid FK tenants,
  provider text,              -- 'openai' | 'openai-compatible'
  api_key_enc text,           -- encrypted provider credential
  base_url text,              -- required only for compatible providers
  updated_at timestamptz,
  UNIQUE (tenant_id, provider)
)
```

`tenant_ai_keys` is used only for non-AI integration credentials (e.g. Apollo). Its legacy AI columns remain for rollback and should be removed in a later cleanup migration.

Later migrations add: `campaigns` (+ `campaign_leads`, `campaign_research`, `campaign_emails`), `research_runs`, `call_sessions`, `call_reports`, `train_prompts`, `ai_prompts`, `problem_reports`, Apollo integration tables, `latency_stats`. **`supabase/migrations/` is the source of truth** — check there before assuming a column or table exists.

### RLS Policy Pattern

Every table has RLS enabled:
- Users can only read/write rows where `tenant_id = auth.jwt() -> 'tenant_id'`
- `tenant_id` is embedded in the Supabase JWT via a custom claim set on login
- Super-admin role bypasses RLS via a service role key (gateway only)

## Multi-Tenancy Model

### Tenant Provisioning Flow
1. Super-admin creates tenant in admin UI → Gateway inserts tenant row
2. An owner user account is created and linked to tenant
3. Owner receives invite email (Supabase Auth magic link)
4. Owner logs in → JWT contains `tenant_id` claim → tenant workspace loads

### Demo Mode
- Plan = `'demo'`, `demo_expires_at` set to +14 days from creation
- Feature restrictions enforced per-route via `enforceDemoLimit(feature)` from `plugins/demo.plugin.ts` (checks today's `usage_daily` row):
  - Max 3 email generations per day
  - Max 5 prospect researches per day
  - Max 2 call simulations per day
- After expiry: read-only mode, no new AI calls allowed

### Tenant Isolation
- All DB queries filtered by `tenant_id` (RLS + explicit WHERE clauses in gateway)
- Separate AI provider config per tenant (they can bring their own key or use platform keys)
- Usage quotas enforced at gateway level before calling AI

## Gateway Conventions

### Request Lifecycle

Every request (except `/health`) passes through two `onRequest` hooks in order:

1. **`authPlugin`** — Verifies the JWT via JWKS fetched from `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` (using `jose`), then looks up the user row and attaches `request.user: UserContext`.
2. **`tenantPlugin`** — Fetches the tenant row for `request.user.tenantId`, merges `demoLimits` from `settings` JSON with `DEFAULT_DEMO_LIMITS`, and attaches `request.tenant: TenantContext`.

Route-level guards in `plugins/guards.ts`:
- `requireRole(minRole)` — numeric hierarchy: `superadmin(4) > owner(3) > admin(2) > user(1)`
- `requireSameTenant()` — `request.params.id` must match user's `tenantId`; superadmin bypasses
- `requireTenantConsistency()` — asserts JWT tenant == resolved tenant (used on all AI routes)

### Usage Tracking
Every AI route handler calls `usageService.track()` after a successful AI response. Always `await` it — never fire-and-forget. The function catches and logs errors internally so it never throws. Exception: in `routes/ai/tts.ts`, `track()` runs *before* `reply.send(stream)` so it doesn't delay the first audio byte — don't reorder it.

### Streaming (chat.ts)
`routes/ai/chat.ts` streams via raw SSE (`event: token|done|error`), not a library wrapper. It tracks client disconnects with `request.raw.on('close', ...)` → `clientGone` flag, checked between chunks so an abandoned request stops calling the AI provider. Preserve this shape and the `clientGone` check when touching streaming routes.

### Routes
`routes/` is organized by feature, one subfolder (or file) per domain: `ai/` (chat, generate-emails, research, coach, coach-report, sequences, campaign-chat, assistant, realtime, transcribe, tts, call-sessions, chat-resilience), plus `campaigns/`, `apollo/`, `tenants/`, `usage/`, `reports/`, `train-prompts/`, `ai-prompts/`, `problem-reports/`, `health.ts`. Route handlers apply the `guards.ts` functions (`requireRole`, `requireSameTenant`, `requireTenantConsistency`) rather than re-checking role/tenant logic inline.

### AI Abstraction
`services/ai/ai-api.service.ts` is the provider-neutral gateway facade. Routes call its text, streaming, research, transcription, speech, and Realtime operations; provider SDKs stay inside adapters under `services/ai/adapters/`.

- **Provider selection**: `AI_<CAPABILITY>_PROVIDER` selects text, research, transcription, TTS, and Realtime independently. Startup fails when a selected adapter lacks the capability.
- **Credential resolution**: one encrypted `tenant_ai_provider_credentials` row per tenant/provider, then provider-specific platform environment fallback. Provider failure never silently sends data to another provider.
- **In production the platform env keys are intentionally not set** — each tenant brings their own key via the admin panel. A "No API key for provider" error for a tenant without keys is expected behaviour, not a bug.
- **Official OpenAI key resolution**: checks the tenant `openai` provider credential, then `AI_OPENAI_API_KEY`.
- **Realtime Train**: `POST /ai/realtime-session` mints a short-lived OpenAI client secret. The browser uses only that ephemeral secret for the direct WebRTC media connection; instructions and the official key remain on the gateway. Enabled only by `tenant.settings.features.realtimeTrain`. Tenants without an official key, browsers without WebRTC/mic support, and Realtime connection failures fall back to the existing HTTP Train pipeline.
- **Current model defaults**: `gpt-5.6-luna` for default text/Train/coach, `gpt-5.6-terra` for research, `gpt-4o-mini-transcribe` for STT, `gpt-4o-mini-tts` for TTS. All use `AI_*_MODEL` env vars. Realtime uses `AI_REALTIME_MODEL`, `AI_REALTIME_VOICE`, and `AI_REALTIME_SECRET_TTL_SECONDS`.
- STT (`/ai/transcribe`) and TTS (`/ai/tts`) always use official OpenAI.

### Train Prompts

Stored in `train_prompts` table. `PROMPT_KEYS` in `services/train-prompts.service.ts` is the authoritative list of valid keys:
- `chat_system`, `coach_system` — base system prompts
- `chat_personality_<type>` — per-personality overlays
- `chat_matrix_<call_type>_<warm|realistic|brutal>` — behaviour matrix (call_type × difficulty)

`getTrainPrompts(tenantId)` merges global rows (`tenant_id IS NULL`) with tenant-specific overrides. Use `interpolate(template, vars)` from the same file to substitute `{{placeholder}}` tokens before sending to the AI.

### AI Prompts (everything except Train)

Prompts for generate/research/sequences/coach/campaign-chat/assistant live in the global `ai_prompts` table (no per-tenant overrides; superadmin edits via admin UI). `AI_PROMPT_KEYS` in `services/ai-prompts.service.ts` is the authoritative key list. Coach pillar lists are stored as newline-separated `key|label|description` lines, parsed by `parsePillarLines()` from the same file. `coach_system` stays in `train_prompts`.

### Error Handling
All errors follow:
```json
{ "error": { "code": "RATE_LIMIT_EXCEEDED", "message": "...", "retryAfter": 60 } }
```

HTTP status codes: 400 validation, 401 unauthenticated, 403 forbidden/demo limit, 429 rate limit, 500 server error.

## Frontend Conventions

### State Management
- **Server state**: `@tanstack/react-query`. Query keys are centralised in `src/api/queryKeys.ts` (`qk` object). Query config presets are in `src/api/queryDefaults.ts` (`STATIC_QUERY`, `USER_CONTENT_QUERY`, `ADMIN_LIVE_QUERY`).
- **UI state**: Zustand (`src/store/ui.store.ts`) — upgrade modal and tenant inactive flag only.

### Internationalisation (i18n)
- Supported languages: `en` (default), `de`, `ru`, `uk` — single source of truth in `src/i18n/index.ts` (`SUPPORTED_LANGUAGES`)
- 13 namespaces per language: `common, auth, landing, generate, research, train, report, admin, profile, campaigns, dashboard, problemReports, assistant` — authoritative list is `NAMESPACES` in `src/i18n/index.ts`
- Locale files: `src/i18n/locales/<lang>/<namespace>.json`
- `LocaleContext` (`src/contexts/LocaleContext.tsx`) manages language state + DB sync; `LanguageSwitcher` component reads `useLocale().supported`
- Reconciliation rule on login: local language wins unless local=`'en'` (device default), in which case DB value is applied.
- Multi-namespace hooks: `useTranslation(['admin', 'train'])`; cross-namespace lookup: `t('key', { ns: 'train' })`
- **Never put brand name `Neurobound` in translation strings** — use `{{brand}}` interpolation with `BRAND` constant from `src/i18n/index.ts`
- Files committed to the repo (code, comments, docs) are English-only — this applies regardless of what language the user chats in.

### API Client
All gateway calls go through `src/api/gateway.ts` — a typed fetch wrapper that:
- Attaches Supabase session JWT automatically
- Handles 401 → triggers re-auth
- Handles 403 demo limit → shows upgrade modal (via `useUiStore`)

### Feature Flags
Read from `tenant.settings.features` object. Check with `useTenantFeatures()` hook before rendering premium UI.

### Admin Routes
- `/admin` — Tenant admin (user management, usage for own tenant)
- `/superadmin` — Super-admin only (all tenants, global usage)
Both are guarded by role check in the router.

## Environment Variables

### Gateway (.env)
```
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=   # local: local-Supabase service_role; prod: sb_secret_… key — never expose to frontend
ENCRYPTION_KEY=              # 64-char hex string (32 bytes) — validated at startup; wrong length = hard crash
AI_OPENAI_API_KEY=           # optional in config; unset in prod (tenants bring own keys)
AI_TEXT_PROVIDER=openai-compatible
AI_RESEARCH_PROVIDER=openai
AI_TRANSCRIPTION_PROVIDER=openai
AI_TTS_PROVIDER=openai
AI_REALTIME_PROVIDER=openai
AI_OPENAI_COMPATIBLE_BASE_URL=https://api.openai.com/v1
AI_OPENAI_COMPATIBLE_API_KEY=
AI_REALTIME_MODEL=gpt-realtime-2.1-mini
AI_REALTIME_VOICE=marin
AI_REALTIME_SECRET_TTL_SECONDS=300
PORT=3001
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
FRONTEND_URL=http://localhost:5173   # required — used for invite-email redirect links
```

> **Note**: There is no `JWT_SECRET` env var. Auth uses JWKS from Supabase's well-known endpoint (`jose` `createRemoteJWKSet`), not a local secret.

### Frontend (.env)
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=      # local: local-Supabase anon; prod: sb_publishable_… key — safe for browser
VITE_GATEWAY_URL=http://localhost:3001
```

## Production Deployment

- **Production**: https://neurobound.tech — Hetzner Cloud CPX22. Caddy terminates TLS, serves `frontend/dist` static, and proxies API calls to the gateway; PM2 runs the gateway daemon. Full runbook (server layout, Caddyfile, DNS) in `README.md`.
- **Auto-deploy**: push to `main` triggers `.github/workflows/deploy.yml` → SSH to server → `git reset --hard origin/main` → `bun install --frozen-lockfile` + `bun run build` → `pm2 startOrReload gateway/ecosystem.config.cjs --update-env` → health check.
- **Deploy ships code only — migrations are NOT applied automatically.** After merging schema changes, run `bunx supabase db push` against prod, otherwise the gateway fails with "schema cache" / table-not-found errors.
- `compose.yml` at the repo root is an optional Docker dev setup, not used in production.

## Key Decisions

- **No backend other than Gateway + Supabase** — keeps infra minimal
- **AI keys server-side only** — security baseline, enables usage tracking
- **Append-only usage_events** — auditability; never mutate logs
- **pg_cron for aggregates** — avoids external cron service
- **Fastify over Express** — better TypeScript support, built-in schema validation, faster
- **Single Supabase project** — RLS handles isolation; separate projects per tenant not needed at this scale

## Agent Routing

`AGENTS.md` (repo root) is the vendor-neutral entry point for coding agents — it exists so Codex/Cursor/etc. get the same rules Claude Code gets from this file. Root rules in this `CLAUDE.md` always win over anything else.

For work under the **Service Quality Strategy** (`docs/strategy/`) — chat latency, TTS, resilience, realtime transport — read `docs/strategy/AGENTS.md` before starting: it defines phase ordering (`0 → 1 → 1.5 → 2 → 3`), requires an eval-harness run before any prompt/model change ships (target location `gateway/scripts/stress-test/`, task B5 — until that lands, the `.agents/skills/train-eval` skill is the stand-in), and has a Definition-of-Done checklist (result rows in `testing-and-acceptance.md`, Work log entry, `graphify update .`, prompt dump if prompts changed).

Reusable agent skills live under `.agents/skills/<name>/SKILL.md` (Claude Code discovers them via `.claude/skills/` symlinks). `train-eval` evaluates the Train call-simulator (prompt quality + TTS regressions) via the `agent-browser` CLI and writes reports to `docs/strategy/test-reports/`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
