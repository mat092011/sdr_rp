# Design Spec — AI Sales Platform (Phases 0–3)

**Date:** 2026-04-05  
**Scope:** Phases 0–3 (Infrastructure → Auth → AI Gateway → Core Features)  
**Approach:** Sequential phase-by-phase (Option A)  
**Default AI provider:** OpenAI (platform-level fallback)  
**Source:** From scratch, based on CLAUDE.md + PROJECT_PLAN.md

---

## Phase 0 — Repository & Infrastructure

### Structure
```
/
├── frontend/       # Vite + React 19 + TypeScript + TailwindCSS
├── gateway/        # Fastify 5 + TypeScript
└── supabase/       # Migrations only, no edge functions
```

No shared packages layer — premature at this scale.

### Frontend scaffold
- Vite default React + TypeScript template
- TailwindCSS v3
- Path alias: `@/` → `src/`
- ESLint + Prettier

### Gateway scaffold
- Fastify 5 + TypeScript
- Built with `tsc`, run with `node dist/server.js`
- No ORM — raw Supabase JS client for DB queries
- ESLint + Prettier

### Supabase
- Local dev via `supabase start` + `supabase db reset`
- Migrations only in `supabase/migrations/`
- No edge functions
- No Docker Compose — Supabase CLI manages the DB container

### CI
- Single GitHub Actions workflow
- Lint + typecheck both apps on every PR
- No automated deploys (Phase 5)

### Environment
- `.env.example` in both `frontend/` and `gateway/` matching variables in CLAUDE.md

**Deliverable:** `npm run dev` works in both apps.

---

## Phase 1 — Auth & Multi-Tenancy

### Database migrations (in order)
1. `tenants` — id, name, slug, plan, is_active, demo_mode boolean DEFAULT true, max_users, ai_provider, settings jsonb, created_at
2. `users` — id (matches auth.users.id), tenant_id, email, full_name, role, is_active, last_seen_at, created_at
3. `tenant_ai_keys` — id, tenant_id (unique), openai_key_enc, gemini_key_enc, anthropic_key_enc, updated_at
4. `usage_events` — id, tenant_id, user_id, event_type, feature, tokens_in, tokens_out, ai_provider, ai_model, metadata jsonb, created_at
5. `usage_daily` — (tenant_id, date) PK, emails_generated, signals_researched, calls_completed, tokens_in, tokens_out, active_users
6. `call_reports` — id, tenant_id, user_id, call_type, transcript jsonb, report jsonb, grade text, created_at (needed by Phase 2 AI routes)

RLS enabled on all tables. Policy pattern:
```sql
tenant_id = (auth.jwt() ->> 'tenant_id')::uuid
```

Custom access token hook injects `tenant_id` and `role` into every Supabase JWT at sign-in.

pg_cron job: aggregate `usage_events` into `usage_daily` hourly.

Indexes: `(tenant_id, created_at)` and `(tenant_id, event_type, created_at)` on `usage_events`.

### Gateway middleware stack
Applied to every route except `GET /health`:
1. **`authenticate`** — verifies Supabase JWT, attaches `request.user = { id, tenantId, role }`
2. **`resolveTenant`** — loads tenant row from DB, attaches `request.tenant`
3. **`enforceDemo`** — if `tenant.demo_mode === true`, enforces daily quotas on AI routes (403 on limit hit)

### Gateway routes (Phase 1)
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/tenants` | super-admin | Create tenant + owner user, send magic link invite |
| GET | `/tenants` | super-admin | List all tenants |
| PATCH | `/tenants/:id` | super-admin | Update plan, settings, demo_mode toggle |
| GET | `/tenants/:id/users` | admin/owner | List users for tenant |
| POST | `/tenants/:id/users` | admin/owner | Invite user (Supabase magic link) |
| PATCH | `/tenants/:id/users/:userId` | admin/owner | Activate/deactivate user |
| PUT | `/tenants/:id/ai-keys` | owner | Store encrypted provider keys |
| GET | `/health` | none | DB connectivity check |

AI key encryption: AES-256-GCM via Node.js `crypto`, key from `ENCRYPTION_KEY` env var.

### Frontend (Phase 1)
**Routes:**
- `/login` — email + password + magic link (Supabase Auth)
- `/admin/users` — user list, invite form, deactivate toggle
- `/admin/ai-keys` — form to set OpenAI/Gemini/Anthropic keys per tenant
- `/superadmin/tenants` — tenant list, create/edit modal, inline demo mode toggle switch per tenant row

**Providers & hooks:**
- `TenantProvider` — wraps app, loads tenant config on auth, exposes `useTenant()`
- `ProtectedRoute` — redirects unauthenticated users to `/login`
- `RoleGuard` — wraps admin/owner-only sections

**Components:**
- `DemoBanner` — persistent top bar when `tenant.demo_mode === true`
- `UpgradeModal` — triggered by 403 `DEMO_LIMIT_EXCEEDED` responses via a simple event emitter (avoids prop-drilling)

**Deliverable:** Super-admin can create a tenant. Tenant owner can log in, invite users, set their AI provider keys.

---

## Phase 2 — Gateway AI Layer & Usage Tracking

### `ai.service.ts`
Four functions, all routing through OpenAI by default:

```ts
chatComplete(tenantId, messages, options) → { content, tokensIn, tokensOut, model }
transcribe(tenantId, audioBuffer)         → { text }           // Whisper
textToSpeech(tenantId, text, voice)       → ReadableStream      // piped to response
webSearch(query)                          → { results[] }       // OpenAI web search tool
```

Key resolution: decrypt `tenant_ai_keys.openai_key_enc` → fall back to `OPENAI_API_KEY` env var. If neither exists, throw 500.

### `usage.service.ts`
Single `track(tenantId, userId, eventType, feature, tokens, metadata)` function. Always awaited after a successful AI response — never fire-and-forget.

### AI routes
All routes require: authenticate + resolveTenant + enforceDemo. The `enforceDemo` middleware counts today's events by querying `usage_events` directly (filtered by `tenant_id`, `feature`, and `date(created_at) = today`) rather than `usage_daily` — this avoids the hourly lag and ensures limits are enforced in real time. Result is compared against `tenant.settings.demoLimits`.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/ai/generate-emails` | Calls `chatComplete`, returns 1–4 email drafts |
| POST | `/ai/research` | Calls `chatComplete` + `webSearch`, returns scored signals array |
| POST | `/ai/chat` | Single call turn: transcript in → prospect reply + warmth score (0–100) |
| POST | `/ai/coach` | Full transcript in → coaching report object; saves to `call_reports`; returns report id |
| POST | `/ai/transcribe` | Multipart audio upload → Whisper → text |
| GET | `/ai/tts` | Query params `text` + `voice` → audio stream (chunked transfer) |

### Gateway report routes
| Method | Path | Description |
|--------|------|-------------|
| GET | `/reports` | Paginated list of call reports for the current user |
| GET | `/reports/:id` | Single report by id |

### Frontend API client (`src/api/gateway.ts`)
- Typed fetch wrapper
- Auto-attaches `Authorization: Bearer <supabase_jwt>`
- On 401 → `supabase.auth.signOut()` + redirect to `/login`
- On 403 `DEMO_LIMIT_EXCEEDED` → fires `upgradeModal.open()` via event emitter

**Deliverable:** All AI features callable through gateway. Every call logged to `usage_events`.

---

## Phase 3 — Core Product Features

### App shell
Authenticated users land on a sidebar layout with four tabs: Generate, Research, Train, Report. Active tab driven by React Router. Persistent header shows tenant name, demo banner (if applicable), and user menu.

### Generate tab (`/generate`)
- Prospect form: name, title, company, signal text, social proof, framework selector (A/B/C/D)
- On submit → `POST /ai/generate-emails`
- Response renders one draft card per framework selected
  - Each card: copy button + "Open in Gmail" link (mailto)
  - Framework D: renders as accordion, one card per touch in the 5-touch sequence
- Demo quota remaining shown below submit button when `tenant.demo_mode === true`

### Research tab (`/research`)
- Single input: company name or LinkedIn URL
- On submit → `POST /ai/research`
- Results: signal cards list
  - Each card: signal type, strength badge (weak/medium/strong), one-paragraph summary, suggested framework badge
  - "Use in Generate" button: pre-fills Generate form with signal as context, navigates to `/generate`
- Demo quota remaining shown when `tenant.demo_mode === true`

### Train tab (`/train`)
Three screens managed by local state machine:

1. **Setup** — call type (cold/warm/demo), persona config (name, role, objection style), language selector
2. **Active call**
   - Hold-to-record mic button (MediaRecorder API)
   - Scrolling transcript: user lines right-aligned, prospect lines left-aligned
   - Warmth meter: 0–100 progress bar, updates after each turn
   - Audio playback of TTS prospect responses
   - Turn pipeline: audio blob → `POST /ai/transcribe` → `POST /ai/chat` → `GET /ai/tts` → play audio
3. **End call** button → calls `POST /ai/coach` with full transcript → navigates to `/report/:id`

### Report tab (`/report`)

**Index (`/report`):**
- Paginated list of past call reports for the current user
- Fetched from `GET /reports`
- Each row: date, call type, grade, duration — click to open detail

**Detail (`/report/:id`):**
- Fetched from `GET /reports/:id` on mount
- Sections: overall grade (letter), pillar breakdown (opening/discovery/objection/close — score + one-sentence feedback each), talk ratio bar, best moment quote, worst moment quote, next drill recommendation
- Report data is always read from DB — no localStorage

**Deliverable:** Full feature set (Generate, Research, Train, Report) working end-to-end via gateway, all logged to usage_events, reports persisted in DB.

---

## Error Response Format
All gateway errors:
```json
{ "error": { "code": "RATE_LIMIT_EXCEEDED", "message": "...", "retryAfter": 60 } }
```
HTTP status: 400 validation, 401 unauthenticated, 403 forbidden/demo limit, 429 rate limit, 500 server error.

---

## Key Constraints
- All AI API calls originate from the gateway — never from the browser
- AI keys live only in gateway environment variables or encrypted DB rows
- `usage_events` is append-only — never update or delete rows
- Every `usage.service.track()` call is awaited — no fire-and-forget
- No localStorage for feature data — all state lives in DB
