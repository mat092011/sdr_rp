# Project Plan — AI Sales Platform (Multi-Tenant)

## Vision

A production-ready, multi-tenant version of the current prototype. Companies (tenants) are provisioned by a super-admin, can invite unlimited users, and get access to the full platform (email generation, prospect research, call simulator, coaching). Usage is tracked per tenant/user/feature for billing and monitoring. New clients start in demo mode with limited daily quotas.

---

## Phase 0 — Repository & Infrastructure Setup

**Goal**: Monorepo scaffolded, local dev environment running, CI in place.

### Tasks
- [ ] Init monorepo root (`/frontend`, `/gateway`, `/supabase`)
- [ ] Set up Supabase project (remote) + local dev via Supabase CLI
- [ ] Scaffold Gateway: Fastify 5 + TypeScript + ESLint + Prettier
- [ ] Scaffold Frontend: Vite + React 19 + TypeScript + TailwindCSS
- [ ] GitHub repo + branch protection on `main`
- [ ] GitHub Actions CI: lint + typecheck on PR
- [ ] Docker Compose for local dev (gateway + supabase)
- [ ] Environment variable templates (`.env.example` for both apps)

**Deliverable**: `npm run dev` in both `frontend/` and `gateway/` starts successfully.

---

## Phase 1 — Auth & Multi-Tenancy Foundation

**Goal**: Tenants and users exist. Login works. JWT carries tenant context.

### Database Migrations
- [ ] `tenants` table with plan, demo flags, settings
- [ ] `users` table linked to `auth.users` + tenant
- [ ] Custom JWT claim hook: inject `tenant_id` + `role` into every Supabase token
- [ ] RLS policies on all tables
- [ ] `tenant_ai_keys` table (encrypted storage)

### Gateway
- [ ] JWT validation plugin (verify Supabase token, attach `request.user`)
- [ ] Tenant resolution middleware (load tenant row from `request.user.tenant_id`)
- [ ] Demo mode middleware (check plan + expiry, attach `request.tenant.demoLimits`)
- [ ] `POST /tenants` — super-admin creates tenant + owner user
- [ ] `GET /tenants` — super-admin lists all tenants
- [ ] `PATCH /tenants/:id` — update plan, settings, demo expiry
- [ ] `GET /tenants/:id/users` — list users for a tenant
- [ ] `POST /tenants/:id/users` — invite user (send Supabase magic link)
- [ ] `PATCH /tenants/:id/users/:userId` — activate/deactivate user
- [ ] `PUT /tenants/:id/ai-keys` — tenant owner sets their AI provider keys (stored encrypted)

### Frontend
- [ ] Supabase client setup (`src/lib/supabase.ts`)
- [ ] Auth flow: login page → session → redirect to app
- [ ] Tenant context provider: load tenant config, plan, features on auth
- [ ] Protected route wrapper (requires auth)
- [ ] Role guard (admin/owner/user)
- [ ] Demo mode banner component
- [ ] Upgrade modal (shown on demo limit hit)
- [ ] Tenant Admin page:
  - [ ] User list with invite/deactivate actions
  - [ ] API key management (set provider keys)
- [ ] Super-admin page:
  - [ ] Tenant list with create/edit/toggle demo

**Deliverable**: Super-admin can create a tenant. Tenant owner can log in, invite users, set their AI provider.

---

## Phase 2 — Gateway AI Layer & Usage Tracking

**Goal**: All AI calls go through the gateway with tracking. Zero AI calls from browser.

### Database Migrations
- [ ] `usage_events` table (append-only)
- [ ] `usage_daily` aggregate table
- [ ] pg_cron job: aggregate usage_events into usage_daily hourly
- [ ] Indexes: `(tenant_id, created_at)`, `(tenant_id, event_type, created_at)`

### Gateway — AI Service
- [ ] `ai.service.ts`: normalize OpenAI / Gemini / Anthropic calls
  - `chatComplete(messages, options)` → `{ content, tokensIn, tokensOut, model }`
  - `transcribe(audioBlob)` → `{ text }` (Whisper)
  - `textToSpeech(text, voice)` → audio stream
  - `webSearch(query)` → `{ results[] }` (Gemini Search / Brave API)
- [ ] Key resolution: tenant's own key → platform fallback key
- [ ] `usage.service.ts`: `track(tenantId, userId, eventType, feature, tokens, metadata)`

### Gateway — AI Routes
- [ ] `POST /ai/generate-emails` — email generation, all 4 frameworks
- [ ] `POST /ai/research` — prospect research + signal scoring
- [ ] `POST /ai/chat` — call simulator turn (prospect response + warmth)
- [ ] `POST /ai/coach` — post-call coaching report
- [ ] `POST /ai/transcribe` — audio → text (multipart upload)
- [ ] `GET /ai/tts` — text → audio stream
- [ ] Demo limit enforcement on every AI route (read from `request.tenant.demoLimits`, check today's `usage_daily`)

### Frontend — API Client
- [ ] `src/api/gateway.ts` typed fetch client
- [ ] Auto-attach Supabase JWT header
- [ ] Handle 403 demo limit → trigger upgrade modal
- [ ] Handle 401 → re-auth

**Deliverable**: All AI features callable through gateway. Every call logged to `usage_events`.

---

## Phase 3 — Core Product Features (Ported + Enhanced)

**Goal**: Generate, Research, Train, Report tabs fully working via gateway.

### Generate Tab — Cold Email
- [ ] Prospect form (name, title, company, signal, social proof, framework selector)
- [ ] API call to `POST /ai/generate-emails`
- [ ] Draft preview with copy + Open in Gmail
- [ ] Framework D: 5-touch sequence display
- [ ] Show remaining demo quota if in demo mode

### Research Tab — Prospect Intelligence
- [ ] Search form (company name / prospect URL)
- [ ] Signal results: type, strength badge, summary, suggested framework
- [ ] "Use in Generate" — pre-fill generate form with signal context
- [ ] Show remaining demo quota

### Train Tab — Call Simulator
- [ ] Setup screen: call type, persona config, language
- [ ] Active call screen:
  - [ ] Hold-to-record mic button
  - [ ] Transcript display (user lines + prospect lines)
  - [ ] Warmth meter (live updating)
  - [ ] Audio playback of prospect responses
- [ ] Audio: MediaRecorder → blob → `POST /ai/transcribe` → `POST /ai/chat` → `GET /ai/tts`

### Report Tab — Coaching
- [ ] Post-call report: overall grade, pillar breakdown, talk ratio
- [ ] Best/worst moment quotes
- [ ] Next drill recommendation
- [ ] Save report to Supabase (`call_reports` table) for history

**Deliverable**: Full feature parity with prototype, all via gateway, all logged.

---

## Phase 4 — Monitoring & Analytics Dashboards

**Goal**: Tenant admins and super-admin have full visibility into usage.

### Database
- [ ] `call_reports` table (per-call coaching results)
- [ ] View: `tenant_usage_summary` (denormalized, fast reads)

### Gateway
- [ ] `GET /usage/summary` — tenant's own aggregate (today, 7d, 30d)
- [ ] `GET /usage/events` — paginated event log for tenant
- [ ] `GET /admin/usage` — super-admin: usage across all tenants
- [ ] `GET /admin/tenants/:id/usage` — detailed usage for one tenant

### Frontend — Tenant Admin Dashboard
- [ ] Usage cards: emails generated, signals researched, calls completed, tokens used
- [ ] Time-series chart: daily usage over 30 days (per feature)
- [ ] Per-user breakdown: most active users, top consumers
- [ ] Call history: list of past call reports with scores

### Frontend — Super-Admin Dashboard
- [ ] Tenant overview table: name, plan, users, last active, total tokens
- [ ] Global usage chart: total events by feature by day
- [ ] Tenant drill-down: click tenant → see their full usage
- [ ] Demo tenant expiry list: tenants expiring in next 7 days

**Deliverable**: Full observability. Super-admin knows exactly who is using what, how much.

---

## Phase 5 — Polish, Security & Production Readiness

**Goal**: Safe to show to real clients.

### Security
- [ ] Rate limiting per tenant (Fastify rate-limit plugin, limits from tenant settings)
- [ ] Input validation on all gateway routes (Fastify JSON schema)
- [ ] AI key encryption at rest (AES-256-GCM via Node.js `crypto`)
- [ ] CORS: whitelist only frontend origin
- [ ] Audit log: super-admin actions recorded to `audit_log` table
- [ ] Session management: token refresh, force logout all sessions for a user

### Demo Mode Hardening
- [ ] Enforce daily limits at gateway (not just frontend)
- [ ] "Demo Mode" watermark on generated email drafts
- [ ] Auto-email to super-admin when demo expires without upgrade

### Observability
- [ ] Gateway structured logging (Pino — built into Fastify)
- [ ] Error tracking (Sentry)
- [ ] Health check endpoint `GET /health` with DB connectivity check

### Deployment
- [ ] Gateway: Dockerfile + Railway/Render/Fly.io deploy config
- [ ] Frontend: Vercel/Netlify deploy config
- [ ] Supabase: production project with connection pooling (pgBouncer)
- [ ] Secrets management (environment-specific `.env` files, not committed)
- [ ] CI/CD: auto-deploy on merge to `main`

**Deliverable**: Platform deployable to production. Ready for first real tenants.

---

## Data Model Summary

```
tenants ──< users
tenants ──< usage_events >── users
tenants ──< usage_daily
tenants ──< tenant_ai_keys
users   ──< call_reports
```

---

## Usage Tracking Reference

| Event Type | Feature | Metadata Fields |
|---|---|---|
| `email_generated` | `generate` | `{ framework, prospectCompany, emailCount }` |
| `signal_researched` | `research` | `{ prospectCompany, signalCount, strongSignals }` |
| `call_started` | `train` | `{ callType, language, persona }` |
| `call_turn` | `train` | `{ turnIndex, callType }` |
| `call_completed` | `train` | `{ callType, turnCount, finalWarmth, grade }` |
| `transcription` | `train` | `{ durationSeconds }` |
| `tts_generated` | `train` | `{ charCount, voice }` |

All AI-touching events also record `tokensIn`, `tokensOut`, `aiProvider`, `aiModel`.

---

## Demo Mode Limits (Default)

| Feature | Daily Limit |
|---|---|
| Email generations | 3 |
| Prospect researches | 5 |
| Call simulations | 2 |
| Total tokens per day | 50,000 |

Limits are stored in `tenants.settings.demoLimits` and can be customized per tenant.

---

## Milestone Timeline

| Milestone | Phase | Key Output |
|---|---|---|
| M0 | Phase 0 | Monorepo running, CI green |
| M1 | Phase 1 | Login works, tenants/users exist |
| M2 | Phase 2 | AI through gateway, usage logged |
| M3 | Phase 3 | All 4 feature tabs working |
| M4 | Phase 4 | Dashboards live for admin + super-admin |
| M5 | Phase 5 | Production deployment, first real client |
