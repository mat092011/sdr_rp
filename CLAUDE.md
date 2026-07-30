# CLAUDE.md — AI Sales Platform (Multi-Tenant)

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
│ Gemini / OpenAI │      │  Auth + PostgreSQL + RLS         │
│ Anthropic Claude│      │  Usage Logs + Tenant Data        │
└─────────────────┘      └──────────────────────────────────┘
```

**Key principle**: All AI API calls originate from the Gateway server — never from the browser. API keys for AI providers live only in Gateway environment variables.

## Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, TailwindCSS | Same stack as prototype |
| Gateway | Bun 1.2+, Fastify 5, TypeScript | REST + streaming support |
| Auth | Supabase Auth | JWT, email/password + magic link |
| Database | Supabase PostgreSQL | RLS enforced everywhere |
| AI | OpenAI-compatible Chat Completions + official OpenAI APIs | Gateway only |
| Audio | OpenAI Whisper (STT), OpenAI TTS | Via gateway proxy |
| Monitoring | Supabase tables + pg_cron aggregation | No external service needed |

## Repository Structure

```
/
├── frontend/                  # React SPA
│   ├── src/
│   │   ├── api/               # Gateway API client (typed)
│   │   ├── components/        # Shared UI components
│   │   ├── features/          # auth, landing, dashboard, generate, research,
│   │   │                      # train, report, campaigns, profile, admin
│   │   ├── contexts/          # Auth, Tenant, Locale contexts
│   │   ├── i18n/              # locales/<en|de|ru|uk>/<namespace>.json
│   │   ├── hooks/             # Shared React hooks
│   │   ├── lib/               # Supabase client, utils
│   │   └── types/             # Shared TypeScript types
│   └── vite.config.ts
│
├── gateway/                   # Fastify API Gateway
│   ├── src/
│   │   ├── server.ts          # Entry — registers all plugins + routes
│   │   ├── config.ts          # Zod-validated env; invalid env = exit at startup
│   │   ├── plugins/           # auth, tenant, demo limits, guards, error handler
│   │   ├── routes/
│   │   │   ├── ai/            # generate-emails, sequences, research, chat, coach,
│   │   │   │                  # call-sessions, campaign-chat, transcribe, tts
│   │   │   ├── ai-prompts/    # Global AI prompt management (superadmin)
│   │   │   ├── apollo/        # Apollo.io lead search + import
│   │   │   ├── campaigns/     # Campaign CRUD + leads + context readiness
│   │   │   ├── capabilities/  # Capability registry + proof library (admin writes)
│   │   │   ├── problem-reports/ # User-filed problem reports
│   │   │   ├── reports/       # Call coaching report history
│   │   │   ├── tenants/       # Tenant CRUD, user mgmt, tenant AI keys
│   │   │   ├── train-prompts/ # Train prompt overrides
│   │   │   └── usage/         # Usage reporting endpoints
│   │   ├── services/          # ai, research, campaign(+leads), apollo, tenant,
│   │   │                      # usage, encryption, train-prompts, ai-prompts,
│   │   │                      # + Generate quality: admission, capability,
│   │   │                      # signal-context, output-validation,
│   │   │                      # generation-evidence, campaign-readiness,
│   │   │                      # quality-metrics, feedback, prompt-registry
│   │   ├── lib/               # Supabase admin client, logger, roles
│   │   └── types/
│   └── tsconfig.json
│
├── supabase/
│   ├── migrations/            # SQL migration files (source of truth for schema)
│   └── seed.sql               # Dev seed data
│
├── docs/                      # Specs & implementation plans
│   └── generate-quality/      # CONTEXT.md — read before touching the Generate pipeline
└── CLAUDE.md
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
  metadata jsonb,             -- email framework, call type, signal count, etc.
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

Application code uses `tenant_ai_keys` only for non-AI integration credentials such as Apollo. Its legacy
AI columns remain temporarily for rollback and should be removed in a later cleanup migration.

Later migrations add more tables: `campaigns` (+ `campaign_leads`, `campaign_research`, `campaign_emails`), `research_runs`, `call_sessions`, `call_reports`, `train_prompts`, `ai_prompts`, `problem_reports`, Apollo integration tables, `latency_stats`. Migrations `0052`–`0056` add the Generate quality tables: `tenant_capabilities`, `proof_units`, `generation_feedback` (and reset the sequence/research prompts). **`supabase/migrations/` is the source of truth** — check there before assuming a column or table exists.

> Migration numbering skips `0044`–`0051`: those belong to the unmerged
> `feat/agent-creator-phase-1a` branch, a separate project. Gaps are fine — Supabase orders
> migrations lexicographically — and this keeps the two mergeable in either order.

### RLS Policy Pattern

Every table has RLS enabled. The pattern:
- Users can only read/write rows where `tenant_id = auth.jwt() -> 'tenant_id'`
- `tenant_id` is embedded in the Supabase JWT via a custom claim set on login
- Super-admin role bypasses RLS via a service role key (gateway only)

## Multi-Tenancy Model

### Tenant Provisioning Flow
1. Super-admin creates tenant in admin UI → Gateway calls Supabase to insert tenant row
2. An owner user account is created and linked to tenant
3. Owner receives invite email (Supabase Auth magic link)
4. Owner logs in → JWT contains `tenant_id` claim → tenant workspace loads

### Demo Mode
- Plan = `'demo'`, `demo_expires_at` set to +14 days from creation
- Feature restrictions enforced per-route via `enforceDemoLimit(feature)` from `plugins/demo.plugin.ts` (checks today's `usage_daily` row):
  - Max 3 email generations per day
  - Max 5 prospect researches per day
  - Max 2 call simulations per day
  - UI shows "Demo Mode" banner + upgrade CTA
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
- `requireRole(minRole)` — uses a numeric hierarchy: `superadmin(4) > owner(3) > admin(2) > user(1)`
- `requireSameTenant()` — `request.params.id` must match user's `tenantId`; superadmin bypasses
- `requireTenantConsistency()` — asserts JWT tenant == resolved tenant (used on all AI routes)

### Usage Tracking
Every AI route handler calls `usageService.track()` after a successful AI response. Always `await` it — never fire-and-forget. The function catches and logs errors internally so it never throws.

### Generate Quality Pipeline

Generate and Research are wrapped in a deterministic evidence pipeline. Full context in
`docs/generate-quality/CONTEXT.md` — read it before changing any of this.

Request path (both `/ai/generate-emails` and `/ai/sequences`):

```
resolveGenerationEvidence()   ← generation-evidence.service.ts, shared by both routes
                                 + /ai/generate-preflight, so they cannot disagree
  ├─ resolveSignalContext()   ← resolves (researchRunId, signalId) from the persisted
  │                             research run, NOT from the request body
  ├─ selectCapability()       ← set intersection of the signal's candidateWorkflows
  │                             with a reviewed capability's supported_workflows
  ├─ selectProof()            ← at most one proof unit, scoped + graded
  └─ evaluateAdmission()      ← deterministic sendability policy
  ↓
one model call
  ↓
validateSingle/validateSequence()  ← hard violations reject after ONE repair attempt
```

Everything except the model call is deterministic and unit-tested. **This was a deliberate
decision** — the spec proposed twelve agents, but once signals and capabilities carry typed
arrays, capability fit is set intersection rather than judgement.

**The load-bearing invariant: absent data never blocks.** Signals from research runs predating
the typed fields, and tenants with an empty capability registry, must behave exactly as before.
`matchOwner()` returns `'unknown'` not `'mismatch'` when there is nothing to compare;
`selectCapability()` returns `evaluated: false` for an empty registry. Several tests exist only to
pin this — do not "fix" one by relaxing the assertion.

Key services: `admission.service.ts`, `capability.service.ts`, `signal-context.service.ts`,
`output-validation.service.ts`, `generation-evidence.service.ts`, `campaign-readiness.service.ts`,
`quality-metrics.service.ts`, `feedback.service.ts`, `prompt-registry.ts`.

Additional routes: `capabilities/` (registry + proof CRUD, admin-gated writes),
`ai/generate-preflight.ts` (verdict with no AI call and no demo-limit spend),
`ai/generation-feedback.ts`, plus `GET /admin/generate-quality` and `GET /campaigns/:id/readiness`.

**Prompt registry.** `services/prompt-registry.ts` declares which routes read which `ai_prompts`
keys, surfaced as badges in the super-admin editor. It exists because `/ai/sequences` once built
its prompts in TypeScript while its DB keys sat editable — someone mirrored a known-good prompt in,
saw no change, and blamed the model. A test asserts every key in `AI_PROMPT_KEYS` has an entry, so
adding a prompt without declaring its consumer fails the build. Note that
`generate_framework_${framework}` and `coach_pillars_${callType}` are composed at runtime and are
therefore invisible to grep.

### AI Abstraction
`services/ai/ai-api.service.ts` is the provider-neutral gateway facade. Routes call its text, streaming,
research, transcription, speech, and Realtime operations; provider SDKs stay inside adapters under
`services/ai/adapters/`.

- **Provider selection**: `AI_<CAPABILITY>_PROVIDER` selects text, research, transcription, TTS, and Realtime independently. Startup fails when a selected adapter lacks the capability.
- **Credential resolution**: one encrypted `tenant_ai_provider_credentials` row per tenant/provider, then provider-specific platform environment fallback. Provider failure never silently sends data to another provider.
- **In production the platform env keys are intentionally not set** — each tenant brings their own key via the admin panel. A "No API key for provider" error for a tenant without keys is expected behaviour, not a bug.
- **Official OpenAI key resolution**: checks the tenant `openai` provider credential, then `AI_OPENAI_API_KEY`.
- **Realtime Train**: `POST /ai/realtime-session` resolves the same official key and mints a short-lived OpenAI client secret. The browser uses only that ephemeral secret for the direct WebRTC media connection; instructions and the official key remain on the gateway. It is enabled only by `tenant.settings.features.realtimeTrain`. Tenants without an official key, browsers without WebRTC/mic support, and Realtime connection failures fall back to the existing HTTP Train pipeline.
- **Current model defaults**: `gpt-5.6-luna` for default text/Train/coach, `gpt-5.6-terra` for research, `gpt-4o-mini-transcribe` for STT, and `gpt-4o-mini-tts` for TTS. All use provider-neutral `AI_*_MODEL` variables. Realtime uses `AI_REALTIME_MODEL`, `AI_REALTIME_VOICE`, and `AI_REALTIME_SECRET_TTL_SECONDS`.
- STT (`/ai/transcribe`) and TTS (`/ai/tts`) always use official OpenAI.

### Train Prompts

AI prompts for the call simulator are stored in the `train_prompts` table and managed at runtime. `PROMPT_KEYS` in `services/train-prompts.service.ts` is the authoritative list of valid keys:
- `chat_system`, `coach_system` — base system prompts
- `chat_personality_<type>` — per-personality overlays
- `chat_matrix_<call_type>_<warm|realistic|brutal>` — behaviour matrix (call_type × difficulty)

`getTrainPrompts(tenantId)` merges global rows (`tenant_id IS NULL`) with tenant-specific overrides. Use `interpolate(template, vars)` from the same file to substitute `{{placeholder}}` tokens before sending to the AI. Super-admins manage global defaults; tenant owners manage their own overrides.

### AI Prompts (everything except Train)

Prompts for generate/research/sequences/coach/campaign-chat live in the global `ai_prompts` table (no per-tenant overrides; superadmin edits via admin UI). `AI_PROMPT_KEYS` in `services/ai-prompts.service.ts` is the authoritative key list. Coach pillar lists are stored as newline-separated `key|label|description` lines, parsed by `parsePillarLines()` from the same file. `coach_system` stays in `train_prompts`.

### Error Handling
All errors follow:
```json
{ "error": { "code": "RATE_LIMIT_EXCEEDED", "message": "...", "retryAfter": 60 } }
```

HTTP status codes: 400 validation, 401 unauthenticated, 403 forbidden/demo limit, 429 rate limit, 500 server error.

## Frontend Conventions

### Internationalisation (i18n)
- Supported languages: `en` (default), `ru`, `uk` — single source of truth in `src/i18n/index.ts` (`SUPPORTED_LANGUAGES`)
- 12 namespaces per language: `common, auth, landing, generate, research, train, report, admin, profile, campaigns, dashboard, problemReports` — authoritative list is `NAMESPACES` in `src/i18n/index.ts`
- Locale files: `src/i18n/locales/<lang>/<namespace>.json`
- `LocaleContext` (`src/contexts/LocaleContext.tsx`) manages language state + DB sync; `LanguageSwitcher` component reads `useLocale().supported`
- Reconciliation rule on login: local language wins unless local=`'en'` (device default), in which case DB value is applied. On first login with a non-English local pref, it syncs local → DB silently.
- Multi-namespace hooks: `useTranslation(['admin', 'train'])`; cross-namespace lookup: `t('key', { ns: 'train' })`
- **Never put brand name `Neurobound` in translation strings** — use `{{brand}}` interpolation with `BRAND` constant from `src/i18n/index.ts`

### API Client
All gateway calls go through `src/api/gateway.ts` — a typed fetch wrapper that:
- Attaches Supabase session JWT automatically
- Handles 401 → triggers re-auth
- Handles 403 demo limit → shows upgrade modal

### Feature Flags
Read from `tenant.settings.features` object. Check with `useTenantFeatures()` hook before rendering premium UI.

Two Generate-quality flags are **off by default**, and behaviour-changing when on:

| Flag | Off (default) | On |
|---|---|---|
| `admissionGate` | The admission verdict is computed, returned and logged, but never suppresses generation | Blocking verdicts return HTTP 200 with a null body and the UI renders remediation |
| `variableSequences` | Sequences are always 5 touches | Length follows the evidence (1–5) |

`admissionGate` is off deliberately: the policy's accuracy has to be observed on real traffic
before it is trusted to refuse work. `GET /admin/generate-quality` reports
`keptDespiteBlockingStatus` — output the policy would have blocked that sellers kept anyway —
which is the number that should decide whether to enable it.

The **output validators are always on**: a missing greeting name or a leaked `{{placeholder}}` has
no legitimate version. They reject only after one repair attempt that names the broken rules.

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
AI_DEFAULT_TEXT_MODEL=gpt-5.6-luna        # generate/sequences/campaign-chat; unset in prod = this default
AI_TRAIN_MODEL=gpt-5.6-luna               # Train chat; unset in prod = this default
AI_COACH_MODEL=gpt-5.6-luna               # coach reports; unset in prod = this default
AI_RESEARCH_MODEL=gpt-5.6-terra           # research; unset in prod = this default
AI_TRANSCRIPTION_MODEL=gpt-4o-mini-transcribe
AI_TTS_MODEL=gpt-4o-mini-tts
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

## Development Workflow

```bash
# First-time setup (copies .env.example files, resets DB, starts both servers)
bun run init-setup-launch

# Normal development (separate terminals)
bun run dev:gateway           # :3001, Bun watch
bun run dev:frontend          # :5173, vite

# Supabase
bun run supabase:start
bun run supabase:reset        # applies all migrations + seed
bun run supabase:status

# Quality (runs both workspaces)
bun run lint
bun run typecheck
bun run build

# Tests. The gateway suite needs env vars present at import time (config.ts is
# Zod-validated and exits on missing ones); dummy values are fine.
cd gateway && SUPABASE_URL="http://127.0.0.1:54321" SUPABASE_SERVICE_ROLE_KEY="dummy" \
  ENCRYPTION_KEY="$(printf '0%.0s' {1..64})" CORS_ORIGIN="http://localhost:5173" \
  FRONTEND_URL="http://localhost:5173" bun test test/
cd gateway && bun test test/admission.test.ts    # single file (same env vars needed)

cd frontend && bun run test                      # vitest; enforces i18n key parity
cd frontend && bun run test:watch
```

A new i18n key must be added to **all four** languages (`en`, `de`, `ru`, `uk`) — the vitest suite
fails on drift.

## Production Deployment

- **Production**: https://neurobound.tech — Hetzner Cloud CPX22. Caddy terminates TLS, serves `frontend/dist` static, and proxies API calls to the gateway; PM2 runs the gateway daemon. Full runbook in `README.md`.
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

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
