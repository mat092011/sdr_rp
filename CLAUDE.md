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
                       │ HTTPS (httpOnly session cookie)
┌──────────────────────▼──────────────────────────────────────┐
│                         GATEWAY                             │
│                Bun + Fastify + TypeScript                   │
│  Better Auth │ Tenant Resolution │ Rate Limiting            │
│  AI Proxy │ Usage Tracking │ Demo Mode Enforcement          │
└──────────┬────────────────────────┬────────────────────────-┘
           │                        │
┌──────────▼──────┐      ┌──────────▼──────────────────────┐
│   AI PROVIDERS  │      │      POSTGRESQL 17 (self-hosted) │
│ Gemini / OpenAI │      │  Auth tables + Tenant Data       │
│ Anthropic Claude│      │  Usage Logs + Screenshots on disk│
└─────────────────┘      └──────────────────────────────────┘
```

**Key principle**: All AI API calls originate from the Gateway server — never from the browser. API keys for AI providers live only in Gateway environment variables.

**Second key principle**: The database is reachable only from the gateway (localhost). There is no RLS and no direct client access — **every query must carry its own `tenant_id` predicate**.

## Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, TailwindCSS | Same stack as prototype |
| Gateway | Bun 1.2+, Fastify 5, TypeScript | REST + streaming support |
| Auth | Better Auth 1.6 | httpOnly session cookies, email/password (bcrypt) + magic link |
| Email | Resend | invites, password resets, magic links |
| Database | Self-hosted PostgreSQL 17 + Kysely | localhost only; isolation enforced in gateway queries |
| AI | OpenAI-compatible Chat Completions + official OpenAI APIs | Gateway only |
| Audio | OpenAI Whisper (STT), OpenAI TTS | Via gateway proxy |
| Monitoring | Postgres tables + a systemd aggregation timer | No external service needed |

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
│   │   ├── lib/               # Better Auth client, utils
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
│   │   │                      # quality-metrics, feedback, candidate-selection,
│   │   │                      # prompt-registry
│   │   ├── lib/               # db (Kysely pool), auth (Better Auth), logger, roles
│   │   └── types/
│   └── tsconfig.json
│
├── db/
│   ├── migrations/            # SQL migration files (source of truth for schema)
│   └── seed.sql               # Dev seed data
│
├── scripts/                   # migrate.ts (checksum-guarded runner), create-local-admin.ts,
│                              # import-supabase-auth.ts, staging reset/seed shell scripts
│
├── docs/                      # Specs & implementation plans (watcher, TTS, latency)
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
  id uuid PK,                 -- FK to auth_user.id (Better Auth identity)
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

-- Usage Aggregates (refreshed hourly by the sdr-usage-aggregate systemd timer)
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

Later migrations add more tables: `campaigns` (+ `campaign_leads`, `campaign_research`, `campaign_emails`), `research_runs`, `call_sessions`, `call_reports`, `train_prompts`, `ai_prompts`, `problem_reports`, Apollo integration tables, `latency_stats`. Migrations `0004`–`0009` add the Generate quality tables: `tenant_capabilities`, `proof_units`, `generation_feedback` and `message_briefs` (and reset the sequence/research prompts). **`db/migrations/` is the source of truth** — check there before assuming a column or table exists.

### Auth Tables (Better Auth)

`auth_user`, `auth_session`, `auth_account`, `auth_verification` — all `uuid` ids, names set via
`modelName` overrides in `gateway/src/lib/auth.ts` (plain `user` beside the app's `users` table
would be a permanent foot-gun). Passwords are bcrypt hashes in
`auth_account.password` where `providerId = 'credential'`; `public.users.id` references
`auth_user.id` with `ON DELETE CASCADE`, so deleting an identity removes the app row too.

### Tenant Isolation — no RLS

**There is no row-level security.** The database is not exposed to clients; the gateway is the
only thing that connects to it, over localhost, with one role. Isolation is therefore entirely
the gateway's job:

- **Every query must include its own `tenant_id` predicate.** A missing `.where('tenant_id', '=', …)`
  is a cross-tenant data leak, not a slow query. Review new queries with that in mind.
- `requireTenantConsistency()` asserts the session's tenant matches the resolved tenant on AI routes.
- Superadmin routes are the deliberate exception and are gated by `requireRole('superadmin')`.

## Multi-Tenancy Model

### Tenant Provisioning Flow
1. Super-admin creates tenant in admin UI → Gateway inserts the tenant row
2. An owner identity is created (`auth_user` + `public.users`) and linked to the tenant
3. Owner receives an invite email (Resend) carrying a Better Auth token → `/accept-invite?token=`
4. Owner sets a password → session cookie issued → tenant workspace loads

### Demo Mode
- Plan = `'demo'`, `demo_expires_at` set to +14 days from creation
- Feature restrictions enforced per-route via `enforceDemoLimit(feature)` from `plugins/demo.plugin.ts` (checks today's `usage_daily` row):
  - Max 3 email generations per day
  - Max 5 prospect researches per day
  - Max 2 call simulations per day
  - UI shows "Demo Mode" banner + upgrade CTA
- After expiry: read-only mode, no new AI calls allowed

### Tenant Isolation
- All DB queries filtered by an explicit `tenant_id` predicate in the gateway — there is no RLS backstop
- Separate AI provider config per tenant: tenants may bring their own key or use the shared platform key; keys are provisioned/managed platform-side via the admin panel (tenant admin UI)
- Usage quotas enforced at gateway level before calling AI

## Gateway Conventions

### Request Lifecycle

`/api/auth/*` is registered first, as an **encapsulated** Fastify plugin that replaces the body
parser with a raw pass-through — Better Auth's handler takes a fetch `Request` and parses it
itself, and Fastify's default JSON parser rejects the empty-body POSTs (sign-out) before any
handler runs. Global JSON parsing is untouched.

Every other request (except `/health` and `/problem-reports/screenshot`) passes through two
`onRequest` hooks in order:

1. **`authPlugin`** — `auth.api.getSession({ headers })` resolves the session cookie, then looks up the user row and attaches `request.user: UserContext` (45 s `userCache`).
2. **`tenantPlugin`** — Fetches the tenant row for `request.user.tenantId`, merges `demoLimits` from `settings` JSON with `DEFAULT_DEMO_LIMITS`, and attaches `request.tenant: TenantContext`.

Route-level guards in `plugins/guards.ts`:
- `requireRole(minRole)` — uses a numeric hierarchy: `superadmin(4) > owner(3) > admin(2) > user(1)`
- `requireSameTenant()` — `request.params.id` must match user's `tenantId`; superadmin bypasses
- `requireTenantConsistency()` — asserts session tenant == resolved tenant (used on all AI routes)

### Database Access (Kysely)

`gateway/src/lib/db.ts` owns the pool. Use `getDb()` for queries; the pool is built lazily so
importing a module in a script doesn't open a connection.

**Traps that PostgREST used to hide** — all of these bit during the migration:
- **`json<T>(value)` is mandatory for every jsonb write.** node-postgres serialises a JS array as a Postgres *array literal*, which makes `[{a:1}]` a syntax error and silently turns `[]` into the empty JSON *object* `{}`.
- `date` columns are kept as `'YYYY-MM-DD'` strings by a global type parser — the default `Date` shifts the day across timezones.
- `numeric` / `bigint` come back as **strings**; coerce with `Number()`.
- Kysely **throws** where Supabase returned `{ data: null, error }`. Missing-row handling is `executeTakeFirst()` + an explicit check.
- `ON CONFLICT` on a *partial* unique index must repeat the index predicate for Postgres to infer it.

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
variantCountFor()             ← candidate-selection.service.ts: how many variants to ask
                                for (medium evidence gets 2, in ONE call — the context
                                dwarfs the email, so it is paid for once)
  ↓
one model call
  ↓
validateSingle/validateSequence()  ← hard violations reject after ONE repair attempt
  ↓
selectVariants()              ← drops near-duplicates; two variants restating one thesis
                                are a false choice
  ↓
persistBrief()                ← writes the approved brief to `message_briefs`, including
                                the exact contextText, so a generation is reproducible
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
`quality-metrics.service.ts`, `feedback.service.ts`, `candidate-selection.service.ts`,
`prompt-registry.ts`.

Additional routes: `capabilities/` (registry + proof CRUD, admin-gated writes),
`ai/generate-preflight.ts` (verdict with no AI call and no demo-limit spend),
`ai/generation-feedback.ts`, plus `GET /admin/generate-quality` and `GET /campaigns/:id/readiness`.

None of the four new tables carry RLS (see "Tenant Isolation — no RLS"), so every read of
`tenant_capabilities`, `proof_units`, `generation_feedback` and `message_briefs` must supply its
own `tenant_id` predicate.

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
- **Key ownership is a platform decision, per tenant:** each tenant either gets its own key for every required provider (encrypted in `tenant_ai_provider_credentials`, set by a super-admin via the admin panel) **or** falls back to the shared platform key (`usePlatformAiKey`, stored on the `platform` tenant / env). Keys are managed platform-side, not supplied by tenants. In prod the platform env keys are typically unset in favour of stored credentials; a "No API key for provider" error for a tenant with neither a provisioned key nor the platform fallback is expected behaviour, not a bug.
- **Official OpenAI key resolution**: checks the tenant `openai` provider credential, then `AI_OPENAI_API_KEY`.
- **Realtime Train**: `POST /ai/realtime-session` resolves the same official key and mints a short-lived OpenAI client secret. The browser uses only that ephemeral secret for the direct WebRTC media connection; instructions and the official key remain on the gateway. It is enabled only by `tenant.settings.features.realtimeTrain`. Tenants without an official key, browsers without WebRTC/mic support, and Realtime connection failures fall back to the existing HTTP Train pipeline.
- **Current model defaults**: `gpt-5.6-luna` for default text/Train/coach, `gpt-5.6-terra` for research, `gpt-4o-mini-transcribe` for STT, and `gpt-4o-mini-tts-2025-12-15` for TTS (pinned snapshot; `marin`/`cedar` live here). All use provider-neutral `AI_*_MODEL` variables. Realtime uses `AI_REALTIME_MODEL`, `AI_REALTIME_VOICE`, and `AI_REALTIME_SECRET_TTL_SECONDS`.
- STT (`/ai/transcribe`) always uses official OpenAI. TTS (`/ai/tts`) defaults to OpenAI but `AI_TTS_PROVIDER` also accepts `cartesia` (Cartesia Sonic REST `/tts/bytes` MP3 behind the same `synthesizeSpeech` seam; route still streams `audio/mpeg`, frontend playback unchanged). **Voice is resolved server-side from the persona `{ gender, language }`** (`services/ai/tts-voices.ts`): Cartesia → a UUID from `AI_CARTESIA_VOICE_ID_<GENDER>_<LANG>` → `_<GENDER>` → `AI_CARTESIA_VOICE_ID`; OpenAI → `AI_TTS_VOICE_FEMALE`/`_MALE` (`marin`/`cedar`). `/ai/tts` takes `language` + `gender` (+ an optional OpenAI `voice` override); `AiSpeechOptions` carries `voice`/`voiceId`/`language`. **Fallback:** on any Cartesia `AiProviderError`, `synthesizeSpeech` re-synthesizes the same voice-neutral text on `AI_TTS_FALLBACK_PROVIDER` (default `openai`) with the matching gender voice — no cross-provider data leak; usage attributes the engine actually used (`fellBack` flag). **No-HD-voice personas:** `AI_CARTESIA_UNSUPPORTED_PERSONAS` (`<gender>:<lang>` pairs, e.g. `female:ru,female:uk` — Cartesia ships no female ru/uk) is checked *before* the attempt and routes those personas straight to `AI_TTS_FALLBACK_PROVIDER`, tagged `noHdVoice` rather than `fellBack`, so a permanent capability gap never looks like an outage. Stated explicitly rather than inferred from a missing voiceId, because the global `AI_CARTESIA_VOICE_ID` would otherwise silently substitute a wrong-language/wrong-gender voice. Per-tenant Cartesia creds resolve via `tenant_ai_provider_credentials` (migration `db/migrations/0004_cartesia_provider_credentials.sql` widened the provider + base_url CHECKs; admin Keys UI has a Cartesia row). Cartesia config also: `AI_CARTESIA_API_KEY`, `AI_CARTESIA_BASE_URL`, `AI_CARTESIA_TTS_MODEL` (default `sonic-3.5`), `AI_CARTESIA_VERSION`, `AI_CARTESIA_SAMPLE_RATE`, `AI_CARTESIA_BIT_RATE`, `AI_CARTESIA_LANGUAGE` (default when a request omits language). Voice UUIDs were chosen in the naturalness audition and are set in the deployed env (staging). **Pre-recorded Train assets** (openers + fillers) are served by the gateway (`GET /ai/opener`, `GET /ai/filler` in `routes/ai/train-assets.ts`), which picks the engine folder from `AI_TTS_PROVIDER` so the frontend stays engine-agnostic; assets live in `gateway/assets/{openers,fillers}/<engine>/…` (generated by `scripts/generate-openers.ts` + `generate-fillers.ts`, one run per engine — live step). Openers use a **fixed name per (lang×gender)** (`frontend/.../train/openers.ts`; `playPrerecordedOpener` falls back to the live LLM+TTS opener on 404). Fillers are keyed by **warmth** (cold/neutral/warm), tone baked via the `/ai/tts` `warmth` field. WS streaming + HD-channel admission control are Phases C/E.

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
- Supported languages: `en` (default), `de`, `ru`, `uk` — single source of truth in `src/i18n/index.ts` (`SUPPORTED_LANGUAGES`)
- 13 namespaces per language: `common, auth, landing, generate, research, train, report, admin, profile, campaigns, dashboard, problemReports, assistant` — authoritative list is `NAMESPACES` in `src/i18n/index.ts`
- Locale files: `src/i18n/locales/<lang>/<namespace>.json`
- `LocaleContext` (`src/contexts/LocaleContext.tsx`) manages language state + DB sync; `LanguageSwitcher` component reads `useLocale().supported`
- Reconciliation rule on login: local language wins unless local=`'en'` (device default), in which case DB value is applied. On first login with a non-English local pref, it syncs local → DB silently.
- Multi-namespace hooks: `useTranslation(['admin', 'train'])`; cross-namespace lookup: `t('key', { ns: 'train' })`
- **Never put brand name `Neurobound` in translation strings** — use `{{brand}}` interpolation with `BRAND` constant from `src/i18n/index.ts`

### API Client
All gateway calls go through `src/api/gateway.ts` — a typed fetch wrapper that:
- Sends `credentials: 'include'` so the session cookie rides along. There is no bearer token, so **every raw `fetch` must set it too** — transcribe, tts, chatStream, screenshot upload
- Handles 401 → triggers re-auth
- Handles 403 demo limit → shows upgrade modal

### Feature Flags
Read from `tenant.settings.features` object. Check with `useTenantFeatures()` hook before rendering premium UI.

Three Generate-quality flags are **off by default**, and behaviour-changing when on:

| Flag | Off (default) | On |
|---|---|---|
| `admissionGate` | The admission verdict is computed, returned and logged, but never suppresses generation | Blocking verdicts return HTTP 200 with a null body and the UI renders remediation |
| `variableSequences` | Sequences are always 5 touches | Length follows the evidence (1–5) |
| `multiCandidate` | One email per request | Medium-evidence cases get 2 variants in **one** call; the seller picks |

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
DATABASE_URL=                # self-hosted Postgres; localhost only
BETTER_AUTH_SECRET=          # >=32 chars; changing it signs everyone out
BETTER_AUTH_URL=             # the gateway's own public origin (it mints the email links)
AUTH_COOKIE_DOMAIN=          # optional; shared parent domain in deployed envs
AUTH_COOKIE_PREFIX=nb        # MUST differ per environment (prod nb / staging nb-staging)
RESEND_API_KEY=              # optional; unset = invite/reset links are logged, not sent
EMAIL_FROM="Neurobound <noreply@neurobound.tech>"
UPLOADS_DIR=                 # problem-report screenshots on local disk
ENCRYPTION_KEY=              # 64-char hex string (32 bytes) — validated at startup; wrong length = hard crash
AI_OPENAI_API_KEY=           # optional in config; unset in prod (keys managed platform-side: per-tenant key or shared platform key)
AI_TEXT_PROVIDER=openai-compatible
AI_RESEARCH_PROVIDER=openai
AI_TRANSCRIPTION_PROVIDER=openai
AI_TTS_PROVIDER=openai       # openai | cartesia
AI_REALTIME_PROVIDER=openai
AI_OPENAI_COMPATIBLE_BASE_URL=https://api.openai.com/v1
AI_OPENAI_COMPATIBLE_API_KEY=
AI_DEFAULT_TEXT_MODEL=gpt-5.6-luna        # generate/sequences/campaign-chat; unset in prod = this default
AI_TRAIN_MODEL=gpt-5.6-luna               # Train chat; unset in prod = this default
AI_COACH_MODEL=gpt-5.6-luna               # coach reports; unset in prod = this default
AI_RESEARCH_MODEL=gpt-5.6-terra           # research; unset in prod = this default
AI_TRANSCRIPTION_MODEL=gpt-4o-mini-transcribe
AI_TTS_MODEL=gpt-4o-mini-tts-2025-12-15    # pinned snapshot; marin/cedar live here
AI_TTS_VOICE_FEMALE=marin                   # Standard (OpenAI) female voice + fallback
AI_TTS_VOICE_MALE=cedar                     # Standard (OpenAI) male voice + fallback
AI_TTS_FALLBACK_PROVIDER=openai             # re-synthesize on this provider if the primary TTS fails
# Cartesia Sonic TTS — only read when AI_TTS_PROVIDER=cartesia
AI_CARTESIA_API_KEY=                        # platform key; per-tenant creds via admin Keys UI
AI_CARTESIA_BASE_URL=https://api.cartesia.ai
AI_CARTESIA_TTS_MODEL=sonic-3.5
AI_CARTESIA_VERSION=2026-03-01
# persona→voiceId map (UUIDs chosen in audition, set in deployed env): _<GENDER>_<LANG> → _<GENDER> → AI_CARTESIA_VOICE_ID
AI_CARTESIA_VOICE_ID=                       # global default library voice UUID
AI_CARTESIA_VOICE_ID_FEMALE=               # + _FEMALE_EN/_DE/_RU/_UK
AI_CARTESIA_VOICE_ID_MALE=                 # + _MALE_EN/_DE/_RU/_UK
AI_CARTESIA_UNSUPPORTED_PERSONAS=female:ru,female:uk  # <gender>:<lang> pairs with no HD voice → Standard engine by design
AI_CARTESIA_SAMPLE_RATE=24000              # match OpenAI mp3 (24 kHz)
AI_CARTESIA_BIT_RATE=128000
AI_CARTESIA_LANGUAGE=en                     # default when a request omits language (per-call de/ru/uk now wired)
AI_REALTIME_MODEL=gpt-realtime-2.1-mini
AI_REALTIME_VOICE=marin
AI_REALTIME_SECRET_TTL_SECONDS=300
PORT=3001
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
FRONTEND_URL=http://localhost:5173   # required — used for invite-email redirect links
```

> **Note**: There is no `JWT_SECRET` and no bearer token anywhere. Sessions are httpOnly cookies signed with `BETTER_AUTH_SECRET`.

### Frontend (.env)
```
VITE_GATEWAY_URL=http://localhost:3001
```

## Development Workflow

```bash
# First-time setup (copies .env.example files, resets DB, starts both servers)
bun run init-setup-launch

# Normal development (separate terminals)
bun run dev:gateway           # :3001, Bun watch
bun run dev:frontend          # :5173, vite

# Database (Docker Postgres from compose.yml)
bun run db:up                 # start the container
bun run db:migrate            # apply pending migrations
bun run db:reset              # drop schema public + replay all migrations + seed
bun run local:admin           # create/reset the local super-admin from .env.local

# Quality (runs both workspaces)
bun run lint
bun run typecheck
bun run build
```

### Tests

The gateway suite needs env vars present at import time (`config.ts` is Zod-validated and exits on
missing ones); dummy values are fine.

```bash
cd gateway && ENCRYPTION_KEY="$(printf '0%.0s' {1..64})" \
  CORS_ORIGIN="http://localhost:5173" FRONTEND_URL="http://localhost:5173" \
  DATABASE_URL="postgres://u@localhost:5432/d" \
  BETTER_AUTH_SECRET="$(printf 'x%.0s' {1..40})" \
  BETTER_AUTH_URL="http://localhost:3001" bun test test/
cd gateway && … bun test test/admission.test.ts   # single file, same env vars

cd frontend && bun run test                        # vitest
cd frontend && bun run test:watch
```

`frontend/src/__tests__/i18nParity.test.ts` asserts every namespace has an identical key set across
`en`, `de`, `ru` and `uk`, so a key added to one language fails the suite until the other three
have it.

## Production Deployment

- **Production**: https://neurobound.tech — Hetzner Cloud CPX22. Caddy terminates TLS, serves `frontend/dist` static, and proxies API calls to the gateway; PM2 runs the gateway daemon. Full runbook in `README.md`.
- **Auto-deploy**: push to `main` triggers `.github/workflows/deploy.yml` → SSH to server → `git reset --hard origin/main` → `bun install --frozen-lockfile` + `bun run build` → `pm2 startOrReload gateway/ecosystem.config.cjs --update-env` → health check.
- **Deploys apply migrations.** `deploy.yml` runs `bun scripts/migrate.ts` on the server (reading `PROD_DATABASE_URL` from `~/.pg-prod.env`) *before* the build, so a failing migration aborts the deploy with the previous release still serving. Never edit an already-applied migration — the runner checksums them and refuses.
- `compose.yml` at the repo root provides the **local development database**; it is not used in production.

## Key Decisions

- **No backend other than Gateway + Postgres** — keeps infra minimal
- **AI keys server-side only** — security baseline, enables usage tracking
- **Append-only usage_events** — auditability; never mutate logs
- **systemd timer for aggregates** — avoids an external cron service; pg_cron can't serve two databases in one cluster (`cron.database_name` is cluster-wide)
- **Fastify over Express** — better TypeScript support, built-in schema validation, faster
- **Self-hosted Postgres, one database per environment** — no vendor API in the hot path, and full control of migrations and backups
- **No RLS** — the database is not client-reachable, so isolation lives in the gateway's query layer. This trades a database backstop for simpler queries and puts the burden on review: a query without a `tenant_id` predicate is a leak

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
