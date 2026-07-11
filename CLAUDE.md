# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# AI Sales Platform (Multi-Tenant)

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
│              Node.js + Fastify + TypeScript                 │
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
| Frontend | React 19, TypeScript, Vite, TailwindCSS | |
| State | Zustand (global) + TanStack React Query (server) | Query cache is tiered |
| Gateway | Node.js 22+, Fastify 5, TypeScript | REST + streaming support |
| Auth | Supabase Auth | JWT, email/password + magic link |
| Database | Supabase PostgreSQL | RLS enforced everywhere |
| AI | OpenAI, Google Gemini, Anthropic | Abstracted behind gateway |
| Audio | OpenAI Whisper (STT), OpenAI TTS | Via gateway proxy |
| Monitoring | Supabase tables + pg_cron aggregation | No external service needed |

## Repository Structure

```
/
├── frontend/                  # React SPA
│   ├── src/
│   │   ├── api/               # Gateway API client (typed)
│   │   ├── components/        # Shared UI components
│   │   ├── contexts/          # React contexts (tenant, auth)
│   │   ├── store/             # Zustand global state stores
│   │   ├── features/          # Feature modules
│   │   │   ├── auth/
│   │   │   ├── dashboard/
│   │   │   ├── generate/      # Cold email generation
│   │   │   ├── research/      # Prospect research
│   │   │   ├── train/         # Call simulator
│   │   │   ├── report/        # Post-call coaching
│   │   │   ├── campaigns/     # Campaign management
│   │   │   └── admin/         # Tenant + super-admin dashboards
│   │   ├── lib/               # Supabase client, utils
│   │   └── types/             # Shared TypeScript types
│   └── vite.config.ts
│
├── gateway/                   # Fastify API Gateway
│   ├── src/
│   │   ├── plugins/           # Fastify plugins (auth, tenant, demo, guards)
│   │   ├── routes/
│   │   │   ├── ai/            # /ai/generate-emails, /ai/research, /ai/chat,
│   │   │   │                  # /ai/coach, /ai/sequences, /ai/campaign-chat,
│   │   │   │                  # /ai/tts, /ai/transcribe
│   │   │   ├── tenants/       # Tenant CRUD (super-admin)
│   │   │   ├── campaigns/     # Campaign CRUD
│   │   │   ├── reports/       # Call report retrieval
│   │   │   ├── train-prompts/ # Prompt management (super-admin + owner)
│   │   │   └── usage/         # Usage reporting endpoints
│   │   ├── services/
│   │   │   ├── ai.service.ts          # Multi-provider AI abstraction
│   │   │   ├── usage.service.ts       # Token/request tracking
│   │   │   ├── tenant.service.ts
│   │   │   ├── campaign.service.ts
│   │   │   ├── train-prompts.service.ts
│   │   │   └── encryption.ts          # AES-256-GCM for tenant AI keys
│   │   └── types/
│   └── tsconfig.json
│
├── supabase/
│   ├── migrations/            # SQL migration files (0001–0014)
│   └── seed.sql               # Dev seed data
│
└── compose.yml                # Docker Compose for local Supabase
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
  ai_provider text,           -- 'openai' | 'gemini' | 'anthropic'
  settings jsonb,             -- theme, feature flags, demo limits overrides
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

-- Tenant AI provider keys (AES-256-GCM encrypted at rest)
tenant_ai_keys (
  id uuid PK,
  tenant_id uuid FK tenants UNIQUE,
  openai_key_enc text,
  gemini_key_enc text,
  anthropic_key_enc text,
  updated_at timestamptz
)

-- Call reports from training sessions
call_reports (
  id uuid PK,
  tenant_id uuid FK tenants,
  user_id uuid FK users,
  ...                         -- coaching feedback, scores, transcript refs
  created_at timestamptz
)

-- AI prompts for call simulator (managed at runtime)
train_prompts (
  id uuid PK,
  tenant_id uuid,             -- NULL = global default
  key text,                   -- see PROMPT_KEYS in train-prompts.service.ts
  content text,
  updated_at timestamptz
)

-- Campaigns
campaigns (
  id uuid PK,
  tenant_id uuid FK tenants,
  ...
  created_at timestamptz
)
```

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
- Feature restrictions enforced in Gateway middleware:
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

A global rate limit of 100 req/min per IP is applied before any route handler via `@fastify/rate-limit`. Demo limits are enforced per-feature via `enforceDemoLimit()` from `demo.plugin.ts`.

Route-level guards in `plugins/guards.ts`:
- `requireRole(minRole)` — uses a numeric hierarchy: `superadmin(4) > owner(3) > admin(2) > user(1)`
- `requireSameTenant()` — `request.params.id` must match user's `tenantId`; superadmin bypasses
- `requireTenantConsistency()` — asserts JWT tenant == resolved tenant (used on all AI routes)

### Usage Tracking
Every AI route handler calls `usageService.track()` after a successful AI response. Always `await` it — never fire-and-forget. The function catches and logs errors internally so it never throws.

### AI Abstraction
`ai.service.ts` exposes `chatComplete`, `transcribe`, and `textToSpeech`.

- **Key resolution**: checks `tenant_ai_keys` table first (decrypting with `ENCRYPTION_KEY` via `encryption.ts`), falls back to platform env vars
- **Current model defaults**: `gpt-4o-mini` (OpenAI), `claude-sonnet-4-6` (Anthropic), `gemini-1.5-flash` (Gemini)
- STT (`/ai/transcribe`) and TTS (`/ai/tts`) always use OpenAI regardless of the tenant's configured provider

### Train Prompts

AI prompts for the call simulator are stored in the `train_prompts` table and managed at runtime. `PROMPT_KEYS` in `services/train-prompts.service.ts` is the authoritative list of valid keys:
- `chat_system`, `coach_system` — base system prompts
- `chat_personality_<type>` — per-personality overlays
- `chat_matrix_<call_type>_<warm|realistic|brutal>` — behaviour matrix (call_type × difficulty)

`getTrainPrompts(tenantId)` merges global rows (`tenant_id IS NULL`) with tenant-specific overrides. Use `interpolate(template, vars)` from the same file to substitute `{{placeholder}}` tokens before sending to the AI. Super-admins manage global defaults; tenant owners manage their own overrides.

### Error Handling
All errors follow:
```json
{ "error": { "code": "RATE_LIMIT_EXCEEDED", "message": "...", "retryAfter": 60 } }
```

HTTP status codes: 400 validation, 401 unauthenticated, 403 forbidden/demo limit, 429 rate limit, 500 server error.

## Frontend Conventions

### API Client
All gateway calls go through `src/api/gateway.ts` — a typed fetch wrapper that:
- Attaches Supabase session JWT automatically
- Handles 401 → triggers re-auth
- Handles 403 demo limit → shows upgrade modal

### State Management
- **Zustand** (`store/`) — global client-side state (UI, session flags)
- **TanStack React Query** — all server state; use the three cache presets from `src/api/queryDefaults.ts`:
  - `STATIC_QUERY` — rarely-changing data (tenant list, train prompt globals, AI key status); 5 min stale, no background refetch
  - `USER_CONTENT_QUERY` — user-facing content (campaigns, reports, dashboard usage); 60 s stale, keeps previous data during pagination
  - `ADMIN_LIVE_QUERY` — admin live panels (users, usage); always revalidates on mount/focus
- **Query keys** — always use the `qk` object from `src/api/queryKeys.ts`; never write inline string arrays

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
SUPABASE_SERVICE_ROLE_KEY=   # never expose to frontend
ENCRYPTION_KEY=              # 64-char hex string (32 bytes) — validated at startup; wrong length = hard crash
OPENAI_API_KEY=              # platform-level fallback key
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
PORT=3001
CORS_ORIGIN=http://localhost:5173
FRONTEND_URL=http://localhost:5173
```

> **Note**: There is no `JWT_SECRET` env var. Auth uses JWKS from Supabase's well-known endpoint (`jose` `createRemoteJWKSet`), not a local secret.

### Frontend (.env)
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=      # public anon key only
VITE_GATEWAY_URL=http://localhost:3001
```

## Development Workflow

```bash
# First-time setup (copies .env.example files, resets DB, starts both servers)
npm run init-setup-launch

# Normal development (separate terminals)
npm run dev:gateway           # :3001, tsx watch
npm run dev:frontend          # :5173, vite

# Supabase
npm run supabase:start
npm run supabase:reset        # applies all migrations + seed
npm run supabase:status

# Testing (frontend only — Vitest)
npm run test -w frontend                                    # run all tests once
npm run test:watch -w frontend                              # watch mode
npx vitest run src/path/to/file.test.ts -w frontend        # single test file

# Quality (runs both workspaces)
npm run lint
npm run typecheck
npm run build

# Formatting (per workspace)
npm run format -w gateway
npm run format -w frontend
```

## Key Decisions

- **No backend other than Gateway + Supabase** — keeps infra minimal
- **AI keys server-side only** — security baseline, enables usage tracking
- **Append-only usage_events** — auditability; never mutate logs
- **pg_cron for aggregates** — avoids external cron service
- **Fastify over Express** — better TypeScript support, built-in schema validation, faster
- **Single Supabase project** — RLS handles isolation; separate projects per tenant not needed at this scale

## graphify

When `graphify-out/` exists, it contains a knowledge graph with god nodes, community structure, and cross-file relationships.

Rules (only apply if `graphify-out/` is present):
- Read `graphify-out/GRAPH_REPORT.md` before reading source files or running searches — it is the primary codebase map
- If `graphify-out/wiki/index.md` exists, navigate it instead of reading raw files
- For cross-module "how does X relate to Y" questions, prefer `graphify query "<question>"`, `graphify path "<A>" "<B>"`, or `graphify explain "<concept>"` over grep
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost)
