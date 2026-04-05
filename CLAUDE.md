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
| Frontend | React 19, TypeScript, Vite, TailwindCSS | Same stack as prototype |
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
│   │   ├── features/          # Feature modules
│   │   │   ├── auth/
│   │   │   ├── generate/      # Cold email generation
│   │   │   ├── research/      # Prospect research
│   │   │   ├── train/         # Call simulator
│   │   │   ├── report/        # Post-call coaching
│   │   │   └── admin/         # Tenant + super-admin dashboards
│   │   ├── hooks/             # Shared React hooks
│   │   ├── lib/               # Supabase client, utils
│   │   └── types/             # Shared TypeScript types
│   └── vite.config.ts
│
├── gateway/                   # Fastify API Gateway
│   ├── src/
│   │   ├── plugins/           # Fastify plugins (auth, cors, rate-limit)
│   │   ├── routes/
│   │   │   ├── ai/            # /ai/generate, /ai/research, /ai/chat, /ai/tts, /ai/stt
│   │   │   ├── tenants/       # Tenant CRUD (super-admin)
│   │   │   ├── users/         # User management within tenant
│   │   │   └── usage/         # Usage reporting endpoints
│   │   ├── services/
│   │   │   ├── ai.service.ts  # Multi-provider AI abstraction
│   │   │   ├── usage.service.ts # Token/request tracking
│   │   │   └── tenant.service.ts
│   │   └── types/
│   └── tsconfig.json
│
├── supabase/
│   ├── migrations/            # SQL migration files
│   └── seed.sql               # Dev seed data
│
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
  ai_provider text,           -- 'openai' | 'gemini' | 'anthropic'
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
tenant_ai_keys (
  id uuid PK,
  tenant_id uuid FK tenants UNIQUE,
  openai_key_enc text,
  gemini_key_enc text,
  anthropic_key_enc text,
  updated_at timestamptz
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

### Auth Middleware
Every route (except `/health`) requires a valid Supabase JWT. The middleware:
1. Validates JWT signature with Supabase JWT secret
2. Extracts `sub` (user_id), `tenant_id`, `role` from claims
3. Attaches to `request.user` for downstream handlers

### Usage Tracking
Every AI route handler calls `usageService.track()` after a successful AI response. Never fire-and-forget for usage — await it to ensure consistency.

### AI Abstraction
`ai.service.ts` exposes a single `callAI(params)` function that:
- Resolves the tenant's configured AI provider
- Fetches the decrypted API key for that provider
- Calls the appropriate provider SDK
- Returns a normalized response `{ content, tokensIn, tokensOut, model }`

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
JWT_SECRET=                  # same as Supabase JWT secret
ENCRYPTION_KEY=              # 32-byte key for encrypting tenant AI keys
OPENAI_API_KEY=              # platform-level fallback key
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
PORT=3001
```

### Frontend (.env)
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=      # public anon key only
VITE_GATEWAY_URL=http://localhost:3001
```

## Development Workflow

1. Start Supabase local: `supabase start`
2. Run migrations: `supabase db reset`
3. Start gateway: `cd gateway && npm run dev`
4. Start frontend: `cd frontend && npm run dev`

## Key Decisions

- **No backend other than Gateway + Supabase** — keeps infra minimal
- **AI keys server-side only** — security baseline, enables usage tracking
- **Append-only usage_events** — auditability; never mutate logs
- **pg_cron for aggregates** — avoids external cron service
- **Fastify over Express** — better TypeScript support, built-in schema validation, faster
- **Single Supabase project** — RLS handles isolation; separate projects per tenant not needed at this scale
