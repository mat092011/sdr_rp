# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Working Agreement

Biased toward caution over speed. Use judgment on trivial tasks.

**Think before coding.** State assumptions; ask when uncertain. If a request has several readings,
present them rather than silently picking one. If a simpler approach exists, say so.

**Simplest thing that works.** No features that weren't asked for, no abstractions for single-use
code, no error handling for impossible states. If 200 lines could be 50, rewrite it.

**Surgical changes.** Every changed line should trace to the request. Don't improve adjacent code,
don't refactor what isn't broken, match surrounding style. Remove imports and helpers *your* change
orphaned; mention pre-existing dead code instead of deleting it.

**Verify, don't assume.** Turn the task into a checkable goal — "fix the bug" becomes "write a test
that reproduces it, then make it pass". For multi-step work, state the steps and how each is
verified. Report what actually happened, including failures.

## Project Overview — AI Sales Platform (Multi-Tenant)

A multi-tenant, AI-powered B2B sales enablement platform. Tenants (companies/clients) get isolated workspaces where their users can generate cold emails, research prospects, simulate sales calls, and receive AI coaching. A super-admin can provision tenants, toggle demo mode, and monitor all usage.

## Architecture

React SPA → Fastify gateway (Bun) → self-hosted Postgres 17 + AI providers. The browser holds only
an httpOnly session cookie; prompts ship from a separate repo (see **Prompts**).

**Two rules everything else follows from:**

1. **All AI calls originate in the gateway, never the browser.** Provider keys live only in gateway
   env or encrypted per-tenant rows.
2. **The database is reachable only from the gateway, over localhost, as one role. There is no RLS**
   — so **every query must carry its own `tenant_id` predicate**.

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

`frontend/` React SPA · `gateway/` Fastify API · `db/migrations/` schema source of truth ·
`scripts/` migrate + staging tooling · `docs/strategy/` Service Quality Strategy (own AGENTS.md
workflow) · `.agents/skills/` vendor-neutral agent skills, symlinked from `.claude/skills/`.

Only the non-obvious placements:

- `gateway/src/config.ts` — Zod-validated env. Invalid env exits at startup, so a missing var is a
  boot failure, not a runtime surprise. Its inline comments are the real env documentation.
- `gateway/src/lib/` — `db.ts` (Kysely pool), `auth.ts` (Better Auth), `prompt-keys.ts`,
  `prompt-contract.ts`.
- `gateway/scripts/` — one-off operational scripts, **not** typechecked by `tsc` (`include` is
  `src/**/*`). Run them to verify changes.
- `frontend/src/features/admin/` — both the tenant admin and superadmin pages.

## Database Schema

**`db/migrations/*.sql` is the source of truth — read it before assuming a column or table exists.**
Kysely types in `gateway/src/types/db.ts` must be widened by hand to match; Kysely will not infer
them and a stale union fails at compile time.

Only what the DDL doesn't tell you:

- **No prompt tables.** Prompts live in the `sdr_rp_prompts` repo (see **Prompts**).
- `tenant_ai_keys` is legacy — application code uses it only for non-AI integration credentials such
  as Apollo. AI credentials live in `tenant_ai_provider_credentials`, encrypted at rest.
- `usage_events` is **append-only**; `usage_daily` is refreshed hourly by the `sdr-usage-aggregate`
  systemd timer. `event_type` and `feature` are `CHECK`-constrained, so a new event kind needs a
  migration — prefer a `metadata` field when the existing type still describes the event.
- `prospect_profiles` caches LinkedIn enrichment per `(tenant_id, normalized_url)`. Every miss
  spends the tenant's own Apollo credits, so the 30-day cache is a cost control, not a latency one;
  `research_runs.prospect_profile` keeps the snapshot that was actually fed to the model so a
  replayed run costs nothing.
- Better Auth tables are `auth_user`, `auth_session`, `auth_account`, `auth_verification` — renamed
  via `modelName` overrides in `lib/auth.ts`, because a plain `user` table beside the app's `users`
  would be a permanent foot-gun. Passwords are bcrypt in `auth_account.password` where
  `providerId = 'credential'`. `public.users.id` references `auth_user.id` `ON DELETE CASCADE`.
  Demo OTPs live in `auth_verification` too — the `emailOTP` plugin needs no table of its own.
- **`lead_applications`, `demo_signups` and `demo_user_quota` carry no `tenant_id`**, and are the
  only tables that do not. All three are written before an account exists or (for the quota) belong
  to one person; reads are superadmin-only, which is what keeps them from leaking. Do not "fix" the
  missing predicate.

### Tenant isolation — no RLS

The database is not client-reachable, so isolation is entirely the gateway's job:

- **Every query needs its own `tenant_id` predicate.** A missing `.where('tenant_id', '=', …)` is a
  cross-tenant leak, not a slow query.
- `requireTenantConsistency()` asserts session tenant == resolved tenant on AI routes.
- Superadmin routes are the deliberate exception, gated by `requireRole('superadmin')`.

## Multi-Tenancy Model

### Tenant Provisioning Flow
1. Super-admin creates tenant in admin UI → Gateway inserts the tenant row
2. An owner identity is created (`auth_user` + `public.users`) and linked to the tenant
3. Owner receives an invite email (Resend) carrying a Better Auth token → `/accept-invite?token=`
4. Owner sets a password → session cookie issued → tenant workspace loads

### Demo Mode (the bespoke pilot tenants)
- Plan = `'demo'`, `demo_expires_at` set to +14 days from creation
- Per **tenant**, per UTC day, enforced by `enforceDemoLimit(feature)` in `plugins/demo.plugin.ts`:
  3 email generations, 5 prospect researches, 2 call simulations, 50 000 tokens
  (`DEFAULT_DEMO_LIMITS`, merged with `settings.demoLimits` in `tenant.plugin.ts`).
- It reads **live `usage_events`**, not `usage_daily` — pg_cron was dropped in migration `0003`, so
  the hourly aggregate is behind by up to an hour and the quota would under-count.
- `enforceDemoLimit` is **not a preHandler**. It is called inline as the handler's first statement
  and sends the reply itself, so every call site is followed by `if (reply.sent) return;`.
- UI shows a "Demo Mode" banner + upgrade CTA. The per-page `DemoUsagePill`s read
  `GET /usage/summary` (i.e. `usage_daily`), so they **under-report** relative to what the gateway
  enforces; a user can see "1 of 3 used" and still get a 403.
- "Read-only after expiry" is only true of the eight AI routes that call
  `enforceDemoLimit`/`enforceTokenBudget`. Everything else stays writable.

### Self-serve demo funnel (`/demo`)

A second, separate thing that happens to share the word "demo". Public page → registration → a
6-digit code by email → a seat on **one shared tenant**, `slug='demo-platform'`, with a **lifetime**
cap. Read `db/migrations/0024_demo_funnel.sql` before changing any of it.

- **Enforcement keys off `tenant.settings.selfServeDemo`, never `plan === 'demo'`** — the pilot
  tenants above are also `plan='demo'` and are billed; a lifetime cap would break them.
- **The shared tenant's `demo_expires_at` MUST stay NULL.** `rejectIfExpired()` runs first for every
  `plan='demo'` tenant, so any timestamp there 403s every demo user the moment it passes, with no
  other symptom. `demoTenantId()` logs loudly if it ever finds one.
- **Its `demoLimits` are abuse ceilings (100 000/day), deliberately.** They are tenant-wide and the
  tenant is shared — at the usual 3/5/2 the third demo user of the day would get nothing.
- `enforceDemoUserQuota(feature)` / `enforceDemoUserTokenBudget` are siblings of the two above, same
  inline-reply convention, 403 `DEMO_QUOTA_EXHAUSTED` (no `retryAfter` — there is no later).
  Allowance = `demo_user_quota` override → `settings.demoUserQuota` → `DEFAULT_DEMO_USER_QUOTA`,
  and it **fails closed**: `PATCH /tenants/:id` replaces the settings JSON wholesale, so an absent
  setting meaning "unlimited" would unlock everyone from one admin slip.
- **`USER_QUOTA_EVENT_TYPES.calls` is `call_started`, not `call_completed`.** Completion is written
  by `/ai/coach`, which only runs if the user opens the report; the gate therefore sits on
  `POST /ai/call-session/start`. This divergence from `FEATURE_EVENT_TYPES` is the point of the
  second map, and is pinned by `test/demo-user-quota.test.ts`.
- Usage is **counted from `usage_events`, never stored as a counter** — an append-only log with no
  delete route is what makes the cap unresettable by the person it applies to. Only
  `PATCH /demo/quota/:userId` (superadmin) can raise it.
- Routes: `routes/demo/index.ts`. `POST /demo/signup` and `POST /demo/activate` are public
  (exempted in `auth.plugin.ts` by method **and** exact path, so `GET /demo/signups` beside them
  stays superadmin-only). `/demo/activate` resolves the session itself, because it runs after Better
  Auth set the cookie but before the `public.users` row exists — the exact state authPlugin 401s on.
- **`/demo/activate` requires a `demo_signups` row**, which is what stops anyone skipping the form
  (and the consent it records) by calling `/api/auth/email-otp/*` directly. An email that already
  belongs to another tenant is signed into **its own workspace** and nothing is touched.
- Idempotency is the unique index on `lower(email)` plus `ON CONFLICT`. A disabled button does not
  survive two tabs. The conflict update refreshes the profile but keeps known attribution
  (`coalesce(excluded.x, demo_signups.x)`), so a later direct visit cannot erase the campaign.
- `emailOTP` (Better Auth) sends the code; `emailAndPassword.disableSignUp` is **on**, so
  `createInvitedUser()` writes `auth_user` + `auth_account` directly rather than via `signUpEmail`.
- Frontend: `features/demo/`, the `demo` i18n namespace, `components/DemoQuotaModal.tsx` (its own
  modal, not `UpgradeModal` — that one says "maybe later", and here there is no later), and
  `hooks/useDemoQuota.ts`, which is what makes the three usage pills show the lifetime cap instead
  of the meaningless shared daily one.

### Tenant Isolation
- All DB queries filtered by an explicit `tenant_id` predicate in the gateway — there is no RLS backstop
- Separate AI provider config per tenant: its own stored key per provider or the shared platform key — a platform decision, set by a super-admin (see **AI Abstraction**)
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

### LinkedIn enrichment on `/ai/research`

`prospectUrl` is the LinkedIn URL the UI already asks for. linkedin.com is **never fetched**:
its `robots.txt` disallows `/in/` and logged-out requests hit an auth wall, so the URL alone told
the model nothing. `services/prospect-profile.service.ts` resolves it through Apollo instead
(`people/match` for `/in/`, name search verified by `linkedin_url` for `/company/`), renders the
facts into the prompt's `{{context}}` — so **no prompt-contract change and no prompts release** —
and returns null on every failure, because research must complete without it. Gated by tenant
`settings.features.linkedinEnrichment` (it spends the tenant's Apollo credits) and budgeted at 6 s.
The block states the facts are provider data, not web sources: `research_system` treats what it is
given as citable, and without that line a job title comes back as a sourced signal.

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

**`tenants.about` reaches the model in exactly one case:** a tenant with no rows in any of the three
registries, which is every tenant on day one. It is labelled `UNREVIEWED COMPANY BACKGROUND` and
forbidden as a source of numbers, customers or capabilities. Without it that tenant's whole prompt
was four lines with no statement of what the product does — measured, not assumed. The moment any
row is reviewed this path is dead, and a tenant with reviewed rows that simply did not match gets
the capability menu instead. The `registry_empty` guidance code fires alongside it.

`resolveGenerationEvidence` takes its five reads as an optional `EvidenceLoaders` argument
defaulting to the real ones, which is how `test/generation-evidence.test.ts` covers the composition
without a database.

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

**Prompt registry.** `services/prompt-registry.ts` declares which routes read which prompt key,
surfaced as badges in the (read-only) super-admin prompt viewer. It exists because `/ai/sequences`
once built its prompts in TypeScript while its keys sat editable — someone mirrored a known-good
prompt in, saw no change, and blamed the model. It owns only the route mapping: the placeholder
list is read from `PROMPT_CONTRACT`, because two hand-maintained copies of the same list drift.
A test asserts every key in `AI_PROMPT_KEYS` has an entry, so
adding a prompt without declaring its consumer fails the build. Note that
`generate_framework_${framework}` and `coach_pillars_${callType}` are composed at runtime and are
therefore invisible to grep.

### AI Abstraction
`services/ai/ai-api.service.ts` is the provider-neutral gateway facade. Routes call its text, streaming,
research, transcription, speech, and Realtime operations (Realtime serves the voice assistant only); provider SDKs stay inside adapters under
`services/ai/adapters/`.

- **Provider selection**: `AI_<CAPABILITY>_PROVIDER` selects text, research, transcription, TTS, and Realtime independently. Startup fails when a selected adapter lacks the capability.
- **Credential resolution**: one encrypted `tenant_ai_provider_credentials` row per tenant/provider, then provider-specific platform environment fallback. Provider failure never silently sends data to another provider.
- **Key ownership is a platform decision, per tenant:** each tenant either gets its own key for every required provider (encrypted in `tenant_ai_provider_credentials`, set by a super-admin via the admin panel) **or** falls back to the shared platform key (`usePlatformAiKey`, stored on the `platform` tenant / env). Keys are managed platform-side, not supplied by tenants. In prod the platform env keys are typically unset in favour of stored credentials; a "No API key for provider" error for a tenant with neither a provisioned key nor the platform fallback is expected behaviour, not a bug.
- **Official OpenAI key resolution**: checks the tenant `openai` provider credential, then `AI_OPENAI_API_KEY`.
- **Realtime is the voice assistant's transport, and nothing else's.** `POST /ai/assistant-session` (`routes/ai/assistant.ts`) resolves the same official key and mints a short-lived OpenAI client secret; the browser gets only that ephemeral secret and drives the WebRTC media connection itself through `frontend/src/lib/realtime/connection.ts` (`features/assistant/**`, the Orb). Instructions (`assistant_system`) and the official key never leave the gateway. **This is the single carve-out from "AI calls originate in the gateway" ([AGENTS.md §2](docs/strategy/AGENTS.md)) and it is not widened** — that is why the STT uplink proxies Deepgram through a gateway socket instead of connecting the browser directly. No tenant feature flag; demo tenants are capped at 20 sessions/day, and a tenant with no official key gets `REALTIME_UNAVAILABLE` 409, which `useAssistantSession.ts` matches to fall back to the text-mode assistant.
- **Train never opens a Realtime session.** The call simulator is STT → LLM → TTS, always. The second lane, its `tenant.settings.features.realtimeTrain` flag, `POST /ai/realtime-session` and the four `AI_REALTIME_IDLE_TIMEOUT_MS`/`_NOISE_REDUCTION`/`_REASONING_EFFORT`/`_COACH_HINTS` variables were removed 2026-09-22 (migration `0025` strips the flag from every tenant). Rationale and the superseded decision rows: `docs/strategy/roadmap.md`. **Live in-call coach hints** — the one feature that lane carried — are now `POST /ai/coach-hint` on the default lane: the gateway asks the model itself after each completed exchange, throttled server-side by `AI_COACH_HINT_MIN_INTERVAL_MS` (20 s, per tenant+user, in memory — the gateway is a single PM2 instance), answering `{ hint: null }` with HTTP 200 on every uninteresting outcome so a hint can never surface as an error mid-call. Usage lands on `call_turn` with `metadata.kind: 'coach_hint'`, so **any hand-written `call_turn` count now needs `metadata->>'kind' IS NULL`** to mean a turn the rep spoke.
- **Current model defaults**: `gpt-5.6-luna` for default text/Train/coach/coach-hint, `gpt-5.6-terra` for research, `gpt-4o-mini-transcribe` for STT, and `gpt-4o-mini-tts-2025-12-15` for TTS (pinned snapshot; `marin`/`cedar` live here). All use provider-neutral `AI_*_MODEL` variables. The assistant's Realtime lane uses `AI_REALTIME_PROVIDER`, `AI_REALTIME_MODEL`, `AI_REALTIME_VOICE`, and `AI_REALTIME_SECRET_TTL_SECONDS`.
- **The text model is overridable at runtime; every other model is not.** `services/ai/model-config.ts` reads `tenants.settings.aiModels.text` from the **platform** tenant (a platform-wide setting that happens to live on a tenant row — it is never read per-tenant, or "the model is bad" and "that tenant is bad" become indistinguishable), 60 s TTL cache, busted by `PUT /admin/model-config`. `AI_DEFAULT_TEXT_MODEL` is the floor, not a seed: no row, an empty override, or a failed lookup all serve the env value rather than failing a generation, and the admin UI shows `source: 'env' | 'db'` so "nobody chose" stays visibly different from "somebody chose the default". Only `generateText`/`chatCompleteWithTools`/`streamText` without an explicit `options.model` follow it — **Train, the coach report and the live coach hint pin `AI_TRAIN_MODEL`/`AI_COACH_MODEL`/`AI_COACH_HINT_MODEL` at their own call sites and are unaffected by design**, not by care. The hint has a pin of its own rather than sharing the report's: that one serves a 3000-token JSON rubric nobody waits on, so the day it moves to a slower reasoning model, sharing it would silently slow every in-call tip with a symptom pointing nowhere near the change. Super-admin → AI model tab. **That sentence is about the *model*. Read the next bullet before assuming Train is isolated.**
- **Train has its own text *credential*, and everything else on the `text` capability shares one.** `AI_TEXT_PROVIDER` selects the provider for the whole capability, so Generate, sequences, campaign chat and the coach all resolve the same `openai-compatible` credential row — and Train used to as well. On 2026-08-04 that row's `base_url` was moved to OpenRouter to bake off models for email generation, and the live call simulator moved with it, silently, because Train keeps reporting its own pinned model. `openai-compatible-train` (migration `0018`) is a fourth credential slot on the **same** `OpenAiCompatibleAdapter` instance; `trainTextProvider()` selects it only when the global text provider is already Compatible, and **an empty slot inherits the shared credential**, so the split is inert until a key is pasted. `usage_events.metadata.credentialSlot` records which slot served a turn — `ai_provider` cannot, because it stores the adapter id, identical on both. The model id must match the slot's endpoint (OpenRouter wants `<vendor>/<model>`, direct OpenAI rejects the prefix); a mismatch is a 400 on every turn and the gateway logs the fix. Setup: `docs/strategy/operations.md` §2.2.
- **OpenRouter** is reached through the existing `openai-compatible` adapter: endpoint `https://openrouter.ai/api/v1` + key in the tenant (or platform-tenant) AI Configuration modal, nothing in env. Everything OpenRouter-specific is gated on the endpoint host in `services/ai/openrouter.ts` — app-attribution headers, the `models` fallback array and `provider.sort` from the model slot, and `usage.cost` — so an Azure/vLLM/plain-OpenAI endpoint keeps seeing a byte-identical body. **Model ids are `<vendor>/<model>[:variant]`**, which is why every parameter rule in `model-parameters.ts` goes through `bareModelId()`; without it `openai/gpt-5.6-luna` matches no pattern and is sent `temperature` + `max_tokens`, which it rejects. Only the `text` capability can move: research needs the OpenAI Responses API `web_search_preview` tool, and STT/TTS/Realtime are OpenAI/Cartesia.
- **Cost**: `usage_events.cost_usd` (migration `0017_ai_cost_usd.sql`, summed into `usage_daily` by `aggregate_usage_hourly()`) is **nullable and NULL means "not reported"**, never zero — only OpenRouter returns a price. `GET /admin/spend` groups `usage_events` live (not the hourly rollup, which has no model axis and lags exactly the hour after a swap when the question is asked) and reports `pricedEvents` beside the sum so a mostly-unpriced window cannot read as a cheap one.
- **Streaming STT (`C6a`, code done, ships dark).** `AI_TRANSCRIPTION_PROVIDER` also accepts `deepgram` (Nova-3 — the only candidate covering all four shipped languages; Cartesia Ink is English-only), which moves **both** transcription seams at once: prerecorded REST behind `transcribe`, and a live socket behind the new `transcribeStream`. The browser→gateway leg is `GET /ai/transcribe/stream`, a `@fastify/websocket` route on the **main app** — so the upgrade request runs the ordinary `authPlugin`/`tenantPlugin` hooks and rides the same Better Auth cookie, no provider key reaches the browser, and Caddy needs no new block. Client audio is the existing MediaRecorder `webm;codecs=opus` timeslice forwarded verbatim; Deepgram auto-detects containerized audio, so **never send `encoding`/`sample_rate`** or it decodes Opus as raw PCM. Gated by `AI_STT_STREAMING_ENABLED` alone — it is a service-wide capability, so unlike streaming TTS there is no per-tenant opt-in; `settings.features.streamingStt` is an **opt-out**, meaningful only when a tenant row sets it to `false` (inverted 2026-08-11, when the opt-in had reached one prod tenant of four and no UI existed to change that). With the env switch off the route refuses the socket, the client remembers the refusal instead of retrying per turn, and the turn keeps MediaRecorder → `/ai/transcribe`. A failed socket resolves the client's `finalize()` **incomplete**, which means "no pre-transcript" and drops the turn onto the recorded blob, so a provider outage costs latency, not the turn. `usage_events.metadata.sttSource` (`batch` | `deepgram-stream`) records which source served a turn — nothing did before, which is why the STT baseline is labelled "fallback path" — plus `firstFinalMs` and `speechFinalLagMs` — the latter is end-of-speech → transcript corrected against Deepgram's own audio timeline (`start + duration` on `Results`), the figure that will retire the 1200 ms client silence detector. **Everything the client sends goes through one ordered queue** (`useSttStream`): audio recorded before the handshake is held rather than dropped — chunk 0 carries the WebM EBML header and losing it makes Deepgram unable to decode the turn at all — and `stop` cannot overtake MediaRecorder's final chunk, which is why the half-close is issued from `onstop` and never from `stopRecording`. Both were live defects found on 2026-08-07 and are pinned by tests. The gateway holds audio the same way while credentials resolve (`PendingAudioRelay`) — three layers now need this buffer, and the rule generalises: **a stream handed to an async setup step must be held, never dropped**, because the first chunk carries the container header. **Capture is armed before it is committed, and the microphone is acquired once per call, not per turn** (`useAudioRecorder.armRecording` / `commitRecording` / `releaseMic`). Both exist because auto mode kept eating the first word or two of every reply. The mic half is `getUserMedia` costing 100–300 ms while auto mode re-arms the instant the prospect stops; the larger half, missed until 2026-08-18, is that `commitRecording`'s only auto-mode caller is barge-in, which needs six consecutive frames above `thresholdRms: 0.06` and resets on any frame below — a soft onset ("I" in "I mean") never clears it, so a recorder started *by* the trigger begins at the first loud syllable. The recorder therefore runs from the moment the turn becomes the rep's; barge-in only marks where speech began, and the held pre-roll is replayed into the uplink chunk 0 first (header intact, no WebM splicing). `useBargeIn` watches that same stream and **must never stop its tracks** — they belong to the call. **The uplink also draws the live transcript**, via `useSttStream`'s `onInterim` forwarded through `useAudioRecorder.reportUplinkInterim`, and it outranks both local recognisers for as long as `sttStream.isActive()`. It has to: Web Speech starts at `commitRecording` — after barge-in, so ~80 ms after the first word — and receives only `lang`, no keyterms, so it mangles precisely the persona and product names the feature exists to get right. Keyed on the socket being *alive* rather than on who spoke last, so a mid-turn drop hands the screen back instead of freezing it, and with streaming off the preview is byte-for-byte what it was before C6a. The same predicate silences `useWhisperInterim`, whose display poll was a billed `/ai/transcribe` call every 1200 ms. **`finalize()` resolves `{ text, complete }`, and only `complete` may be submitted:** `settle()` is reached from five places and only the gateway's `done` frame means the provider flushed, so a bare string let a cut-short stream submit a prefix of the sentence as the whole turn. Per-call proper nouns (persona name/title/company, `campaignContext.productName`) ride the `start` frame as Deepgram `keyterm` parameters, bounded server-side by `sanitizeKeyterms`; `AI_DEEPGRAM_MULTILINGUAL` swaps the call language for `language=multi` when reps mix languages. Web Speech, `useSilenceDetector` and `hold` mode are all still live: removing them is `C6b`, **a NO-GO at `endpointing=300`** — the `speechFinalCount`/`speechAfterFinalMs` shadow telemetry says 14 of 16 prod turns would have been cut mid-sentence. Setup: `docs/strategy/operations.md` §2.3; local stub: `gateway/scripts/deepgram-stub.ts`.
- STT (`/ai/transcribe`) uses official OpenAI unless `AI_TRANSCRIPTION_PROVIDER=deepgram`. TTS (`/ai/tts`) defaults to OpenAI but `AI_TTS_PROVIDER` also accepts `cartesia` (Cartesia Sonic REST `/tts/bytes` MP3 behind the same `synthesizeSpeech` seam; route still streams `audio/mpeg`, frontend playback unchanged). **Voice is resolved server-side from the persona `{ gender, language }`** (`services/ai/tts-voices.ts`): Cartesia → a UUID from `AI_CARTESIA_VOICE_ID_<GENDER>_<LANG>` → `_<GENDER>` → `AI_CARTESIA_VOICE_ID`; OpenAI → `AI_TTS_VOICE_FEMALE`/`_MALE` (`marin`/`cedar`). `/ai/tts` takes `language` + `gender` (+ an optional OpenAI `voice` override); `AiSpeechOptions` carries `voice`/`voiceId`/`language`. **Fallback:** on any Cartesia `AiProviderError`, `synthesizeSpeech` re-synthesizes the same voice-neutral text on `AI_TTS_FALLBACK_PROVIDER` (default `openai`) with the matching gender voice — no cross-provider data leak; usage attributes the engine actually used (`fellBack` flag). **No-HD-voice personas:** `AI_CARTESIA_UNSUPPORTED_PERSONAS` (`<gender>:<lang>` pairs, e.g. `female:ru,female:uk` — Cartesia ships no female ru/uk) is checked *before* the attempt and routes those personas straight to `AI_TTS_FALLBACK_PROVIDER`, tagged `noHdVoice` rather than `fellBack`, so a permanent capability gap never looks like an outage. Stated explicitly rather than inferred from a missing voiceId, because the global `AI_CARTESIA_VOICE_ID` would otherwise silently substitute a wrong-language/wrong-gender voice. Per-tenant Cartesia creds resolve via `tenant_ai_provider_credentials` (migration `db/migrations/0004_cartesia_provider_credentials.sql` widened the provider + base_url CHECKs; admin Keys UI has a Cartesia row). Cartesia config also: `AI_CARTESIA_API_KEY`, `AI_CARTESIA_BASE_URL`, `AI_CARTESIA_TTS_MODEL` (default `sonic-3.5`), `AI_CARTESIA_VERSION`, `AI_CARTESIA_SAMPLE_RATE`, `AI_CARTESIA_BIT_RATE`, `AI_CARTESIA_LANGUAGE` (default when a request omits language). Voice UUIDs were chosen in the naturalness audition and are set in the deployed env (staging). **Pre-recorded Train assets** (openers + fillers) are served by the gateway (`GET /ai/opener`, `GET /ai/filler` in `routes/ai/train-assets.ts`), which picks the engine folder from `AI_TTS_PROVIDER` so the frontend stays engine-agnostic; assets live in `gateway/assets/{openers,fillers}/<engine>/…` (generated by the train-eval skill's `generate-assets.mjs`, one run per engine — live step). Openers use a **fixed name per (lang×gender)** (`frontend/.../train/openers.ts`; `playPrerecordedOpener` falls back to the live LLM+TTS opener on 404). Fillers are keyed by **warmth** (cold/neutral/warm), tone baked via the `/ai/tts` `warmth` field. **Streaming TTS (Phase C, code done):** `POST /ai/tts/stream` (same request contract as `/ai/tts`) relays **raw PCM** (`audio/pcm;rate=…;encoding=pcm_s16le`, chunked) from a persistent per-API-key Cartesia **WebSocket** (`services/ai/adapters/cartesia-ws.ts`, hand-rolled on Bun's native WebSocket — no SDK; one `context_id` per sentence, `continue:false`; barge-in/abort sends a `cancel` frame). Gated by `AI_TTS_STREAMING_ENABLED` (env kill switch) **and** tenant `settings.features.streamingTts`; every whole-clip case (flag off, OpenAI engine, noHdVoice persona, pre-audio failure → Standard fallback) replies `audio/mpeg` instead and the **client branches on Content-Type**. The facade (`synthesizeSpeechStream`) resolves only after the first audio chunk, so `ttsTtfbMs` keeps its meaning and pre-audio errors fall back before headers commit; PCM is cached under a `pcm:<rate>:<lang>` key (never on error/abort). Frontend: `useTtsQueue` slots are a `url | pcm` union — fillers/openers/MP3 fallbacks stay on the shared `<audio>` element, PCM slots play through a Web-Audio scheduler (`features/train/pcmAudio.ts`: s16le decode with cross-chunk byte carry, gapless `AudioBufferSourceNode` scheduling); a stream that dies before any audio retries once via `/ai/tts`, after audible audio it finishes with what arrived (never replays). Streaming-WS config: `AI_CARTESIA_WS_URL` (default derived from base URL), `AI_CARTESIA_WS_TTFB_TIMEOUT_MS`, `AI_CARTESIA_WS_IDLE_CLOSE_MS`, `AI_CARTESIA_MAX_BUFFER_DELAY_MS` (inert while `continue:false`). Live latency probe + cross-browser smoke are deferred (separate session).
- **HD-channel admission control + idle lifecycle (Phase E, code done):** the HD engine caps concurrent streams (15 on Cartesia Scale), so **the engine is chosen once per call and pinned**, never re-decided mid-call. `POST /ai/call-session/start` reserves a channel inside one transaction under `pg_advisory_xact_lock(<ns>, hashtext(tenant_id))` (counting outside a lock would let N simultaneous starts all admit), writes `call_sessions.tts_engine` (`db/migrations/0005_call_session_hd_channels.sql` adds it plus `last_seen_at`), and returns `{ callSessionId, ttsEngine, audioTier, idle }`. Calls past the cap get the Standard engine — cheaper per minute, so **the cap is a quality boundary, not a spend one**. Cap = tenant `settings.hdAudio.concurrency` (super-admin → Edit Tenant → "HD audio channels") else `AI_HD_AUDIO_DEFAULT_CONCURRENCY`. **The client sends only a `callSessionId`, never an engine:** `/ai/tts`, `/ai/tts/stream`, `GET /ai/opener` and `GET /ai/filler` resolve the pin server-side (`services/train/hd-channels.service.ts`, memoised per **tenant+user+session** — keying by session id alone would let a warm entry answer a request the tenant predicate would reject), and `ttsRequestSchema` has no engine field, so a forged one is stripped by zod. The asset routes follow the *pinned* engine, not `AI_TTS_PROVIDER`, or a Standard call would open with an HD-voiced clip. The facade takes the pin via `TtsSynthesisOptions.engine`; with `engine:'openai'` the fallback/`noHdVoice` branches self-disable (primary === fallback). **Channel accounting:** a channel is an `active` row with `tts_engine='cartesia'` and fresh `last_seen_at`; the client beats every 30 s (`useCallHeartbeat`) and `AI_HD_CHANNEL_TTL_MS` (90 s) reclaims crashed tabs. **Reclaim is count-only — `status` is never rewritten**, because resume-draft depends on stale `active` rows surviving. **Idle lifecycle:** rep silence past `AI_IDLE_NUDGE_MS` (45 s) makes the prospect check in, past `AI_IDLE_HANGUP_MS` (90 s) it signs off and the call completes (`abandoned` in usage); only *rep* speech resets the clock, and the hangup waits for the sign-off to finish playing. Lines are a **static gateway module** (`services/train/idle-lines.ts`, en/de/ru/uk × personality × difficulty; ru/uk avoid gender-inflected past-tense verbs) rather than prompt rows — no prompt key in this repo has a language axis, and the openers already establish the static per-language prospect-utterance pattern; they travel to the client in the start response, so promoting them to editable rows later is gateway-only. Phase E is **on by default** whenever `AI_TTS_PROVIDER=cartesia` (no feature flag — it exists to keep calls working at the ceiling) and inert on OpenAI. Live acceptance (force-overflow, TTL reclaim, idle by ear) is deferred.

### Prompts

**There are no prompt tables in Postgres and no per-tenant prompt overrides.** All 42 prompts live in
the separate **`sdr_rp_prompts`** repo and deploy on their own pipeline — no app build, no PM2
restart, ~15 s. Every tenant gets identical text.

- **Vocabulary**: `PROMPT_KEYS` (23 train) and `AI_PROMPT_KEYS` (19 ai) in `lib/prompt-keys.ts` — a
  leaf module with no imports, because both the services and the contract need it and anything else
  is an import cycle.
- **Reading them**: `getTrainPrompts()` and `getAiPrompts()` are **synchronous** and hit no database.
  They read a frozen in-memory bundle; disk is touched once at boot and once per reload.
- **Loading them**: `services/global-prompts.ts`. `src/prompts/baseline.json` compiled into the build
  is the floor; `PROMPTS_DIR` overlays it when set. Reload is **SIGHUP**
  (`pm2 sendSignal SIGHUP gateway`) — a signal, not a route, so nothing is exposed through Caddy.
  `baseline.json` is **generated** — a copy of a prompts-repo release, refreshed **deliberately** by
  `bun gateway/scripts/refresh-baseline.ts <tag>`. Never hand-edit it. It is a floor for a fresh
  server or a rejected artifact, not the delivery path, so it does not need to be current; the
  workflow that used to open a PR per release produced nine unmerged PRs and a stale baseline
  anyway. There is no npm dependency on the prompts repo: it is private, and the server's GitHub
  key is scoped to `sdr_rp` alone, so a git dependency could not install there.
- **The contract** (`lib/prompt-contract.ts`) is what keeps prompts and code honest. Per key it
  declares `vars` (everything the call site supplies — an allowed superset) and `requiredVars`
  (what a prompt must still reference). The split is deliberate: prompts and code ship
  independently, so an exact match would deadlock every change in one repo or the other.
- **Four enforcement points, all from that one table**: `interpolate(template, vars, promptKey)`
  throws outside production if a call site drifts from the contract; `GET /prompt-contract`
  (`routes/prompt-contract.ts`, public like `/health`) serves it to the prompts repo's gate; the
  deploy script pre-flights `promptContractHash` (below); and `loadPrompts()` re-validates every
  artifact against the *compiled* contract before swapping it in — **a rejected artifact leaves the
  previous prompts serving**, which is what makes independent deploys safe. Covered by
  `test/global-prompts.test.ts`.
- **The contract is served, not mirrored.** It used to cross the repo boundary as a committed
  `contract.json` synced by a workflow that opened PRs; that is exactly how the repos drifted —
  prompt releases `v2026.07.31-7`…`v2026.08.01-1` passed a gate built on a contract no deployed
  gateway ran, and staging silently fell back to its baseline. The gate now fetches from the
  environment it is about to deploy to, so there is no copy to go stale.
- **`promptContractHash()`** fingerprints the compiled contract (sha256, keys sorted, so it tracks
  content not declaration order). It is exposed on `/health` and `/prompt-contract`; the prompt
  deploy stamps the hash it validated against into the artifact. The deploy script compares the two
  **before** the symlink swap and refuses on mismatch — which now also catches an app release that
  landed *between* the gate and the swap. It only blocks when *both* sides report a hash.
- **Both app deploys assert `lastPromptLoad.ok`** after restart. Widening `vars` is always safe;
  narrowing them orphans the deployed artifact, and the fallback to the bundled baseline is
  otherwise invisible. The release that breaks the prompts is the one that goes red.
- **`chat_matrix_*` / `chat_personality_*` must contain no placeholders.** They are substituted as
  *values* into `chat_system`, and `String.replace` does not rescan inserted text, so a `{{x}}` in
  one of them reaches the model literally. The contract marks them `rule: 'noPlaceholders'`.
- Coach pillar lists stay newline-separated `key|label|description`, parsed by `parsePillarLines()`.
- `sequences_system` / `sequences_user_template` **are read at request time** by
  `routes/ai/sequences.ts`. That route used to build its prompts in TypeScript while these keys sat
  editable in the admin UI — someone mirrored a known-good prompt in, saw no behaviour change, and
  blamed the model. `services/prompt-registry.ts` exists so that cannot recur silently.

Changing what a prompt may use: edit `lib/prompt-contract.ts` and ship it. **Add to `vars` first,
use it in a prompt second** — the prompts repo's gate reads the contract live, so it sees the new
var as soon as the environment runs it. Nothing to export, nothing to sync. To gate prompts against
a contract that only exists on your working tree, export it locally and point the gate at the file:

```bash
bun gateway/scripts/export-prompt-contract.ts /tmp/contract.json
cd ../sdr_rp_prompts && CONTRACT_FILE=/tmp/contract.json bun run check
```

### Error Handling
All errors follow:
```json
{ "error": { "code": "RATE_LIMIT_EXCEEDED", "message": "...", "retryAfter": 60 } }
```

HTTP status codes: 400 validation, 401 unauthenticated, 403 forbidden/demo limit, 429 rate limit,
500 server error, **502 the model returned nothing usable** (`EMAIL_FAILED_VALIDATION`,
`SEQUENCE_GENERATION_FAILED` — the generation ran but failed the output validators even after the
repair attempt; the request is sound, the upstream answer is not).

## Frontend Conventions

### Internationalisation (i18n)
- Supported languages: `en` (default), `de`, `ru`, `uk` — single source of truth in `src/i18n/index.ts` (`SUPPORTED_LANGUAGES`)
- 14 namespaces per language: `common, auth, landing, generate, research, train, report, admin, profile, campaigns, dashboard, problemReports, assistant, demo` — authoritative list is `NAMESPACES` in `src/i18n/index.ts`
- Locale files: `src/i18n/locales/<lang>/<namespace>.json`
- `LocaleContext` (`src/contexts/LocaleContext.tsx`) manages language state + DB sync; `LanguageSwitcher` component reads `useLocale().supported`
- Reconciliation rule on login: local language wins unless local=`'en'` (device default), in which case DB value is applied. On first login with a non-English local pref, it syncs local → DB silently.
- Multi-namespace hooks: `useTranslation(['admin', 'train'])`; cross-namespace lookup: `t('key', { ns: 'train' })`
- **Never put brand name `Neurobound` in translation strings** — use `{{brand}}` interpolation with `BRAND` constant from `src/i18n/index.ts`
- **Dictionaries load in two halves, not all at once** (2026-09-21). `locales/<lang>/core.ts` is `common, landing, demo, auth` — everything an anonymous visitor or the sign-in screens can reach; `locales/<lang>/app.ts` is the other ten, which only render behind sign-in. English `core` is the one static import, because it is `fallbackLng` and a missing key has to resolve without a fetch. Everything else arrives through `loadLanguage(lng)` (core) and `loadAppNamespaces(lng)` (app).
  - **A caller must await the load before `changeLanguage`.** The three that do: `main.tsx` before `createRoot`, `entry-server.tsx` before the prerender, and `LocaleProvider.applyLanguage`. Skip it and the first render in that language shows raw keys — and on a prerendered page the client render replaces translated markup with English.
  - **A signed-in route must be declared with `appPage()` in `App.tsx`, not `lazy()`.** `appPage` awaits the `app` half alongside the route's own chunk, so the Suspense fallback covers both. A route added with bare `lazy()` will paint keys for as long as the dictionary takes to arrive.
  - All four dictionaries are preloaded in `test-setup.ts`, so tests keep the old all-at-once shape.
- **Super Admin is not localised, deliberately** (Artem, 2026-09-21). `/superadmin` and its tabs and modals are a dev-only surface — the team is the only audience — so their strings are plain English **in the markup**, with no `t()` and no keys. This is the one exception to "strings go through `t()`", nothing lints for it, and the reason is cost: the `superAdmin` subtree was 85 of `admin.json`'s 168 keys and shipped to every signed-in user in their language, because `admin` is in the `app` half. **`tenantAdmin` in the same file stays localised** — tenant owners are customers. If Super Admin is ever opened to customers, the strings get extracted then; the markup will have been redesigned by then anyway.

### Analytics

PostHog (EU cloud), wired in `src/lib/analytics.ts` — the whole wrapper. Strict opt-in
(`opt_out_capturing_by_default`), with `cookieless_mode: 'on_reject'` so a declining visitor is
still counted without a durable identifier. `posthog-js` is imported **only** in `main.tsx`, so the
build-time prerender can never reach it; `capture()` is a no-op there, and during local dev and CI,
because there is no key.

Custom events go through `capture(event, props)` and nothing else:

- `AnalyticsEvent` is a closed union, so renaming an event is a compile error rather than a
  silently orphaned funnel.
- **`DENIED_PROP_KEYS` is a control, not a convention.** It throws in dev and strips in prod for
  `email`, `name`, `company`, `phone`, `transcript`, `otp` and friends. `company` is on the list
  despite being firmographic: at demo volumes it identifies a person.
- `AnalyticsIdentity` sends `identify(user.id)` with **no email and no name** — the id is the join
  key back to Postgres, which is where those live and where a human reads them.

The split that makes "track the user's email" and "no PII in analytics" both true: Postgres holds
100 % of the funnel's identities (`demo_signups`, no consent gate, first-party and necessary to
deliver what was asked for); PostHog holds the behaviour of the consenting subset, keyed by
`distinct_id` with closed-vocabulary cohort dimensions only.

### API Client
All gateway calls go through `src/api/gateway.ts` — a typed fetch wrapper that:
- Sends `credentials: 'include'` so the session cookie rides along. There is no bearer token, so **every raw `fetch` must set it too** — transcribe, tts, chatStream, screenshot upload
- Handles 401 → triggers re-auth
- Handles 403 demo limit → shows upgrade modal

### Server State (TanStack Query)

Two conventions, both enforced by tests in `src/__tests__/`:

- **Every query key comes from the `qk` object in `src/api/queryKeys.ts`.** No inline array literals —
  invalidation after mutations relies on keys matching exactly.
- **Cache policy comes from one of three presets in `src/api/queryDefaults.ts`**, not hand-written
  `staleTime`s: `STATIC_QUERY` (reference data), `USER_CONTENT_QUERY` (campaigns/reports/dashboard),
  `ADMIN_LIVE_QUERY` (stale-while-revalidate for admin panels).

`zustand` holds only client-side UI state; anything from the gateway goes through React Query.

### Feature Flags
Read from the `tenant.settings.features` object via `useTenant()` (`contexts/TenantContext.tsx`),
checking the flag by hand: `tenant?.settings.features?.streamingTts === true`.
Note `streamingStt` is an **opt-out**, so it is tested with `!== false`.
`realtimeTrain` was removed from every tenant by migration `0025` (2026-09-22) along with the lane
it gated — do not reintroduce it.

**A/B switches are not feature flags** (`E15`, migration `0027`). `settings.experiments.<key>`
(`"on"`/`"off"`; only `fillers` so far, default `on`) is resolved by the gateway **once per call** at
`POST /ai/call-session/start`, pinned on `call_sessions.experiment_arms` and returned as `arms` in the
start response — the client obeys it and never reads `settings.experiments` itself, and no request
schema carries an arm. Train routes that write usage accept an optional `callSessionId` and stamp
`metadata.arms` + `metadata.callSessionId`. An `off` arm must be byte-identical to the path before the
feature. Set per tenant in Super Admin → Tenants → "Fillers (A/B)" (or SQL). Procedure and analysis
query: `docs/strategy/operations.md` §8.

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

The **output validators are always on**, and a rule is `hard` only when the defect has no legitimate
version: a missing greeting name, an unrendered merge field, a claimed voicemail the system never
left. Style rules — a missing sign-off, the seven stock phrases — are `soft`: recorded so a rising
rate still shows a prompt regression, never a reason to withhold copy. They were hard once, and
rejected a breakup touch saying "closing the loop", a sign-off reading "The Neurobound team", and
the phrase "Your [Series B] announcement". Hard violations reject only after one repair attempt that
names the broken rules, and the failed attempt is recorded as `email_generation_failed` /
`sequence_generation_failed` so it stays in telemetry without spending a demo slot.

### Admin Routes
- `/admin` — Tenant admin (user management, usage for own tenant)
- `/superadmin` — Super-admin only (all tenants, global usage). Ten tabs; "Demo signups" is where
  the self-serve funnel's names, emails and spent quota are read, and the only place a cap can be
  raised. Analytics deliberately never receives any of that.
Both are guarded by role check in the router.

### Public marketing routes
`src/i18n/routing.ts` `MARKETING_ROUTES` is the single source of truth, shared by the router, the
links, the sitemap and the prerender. Adding one means four touches: that array, `ROUTE_SLUGS` in
`seo/config.ts`, `ROUTE_MODULES` in `scripts/prerender.ts` (typed `Record<MarketingRoute, string>`,
so a missing entry is a compile error rather than a build-time crash), and the `<Route>`s in
`App.tsx` — the unprefixed one plus the `NON_DEFAULT_LOCALES` set. Caddy needs nothing;
`try_files` already serves new directories. An OG card is **not** automatic: a route left out of
`OG_CARD_ROUTES` falls back to the home card, which `/privacy`, `/cookies` and `/demo` all do.
`/demo` also sits in `BARE_MARKETING_ROUTES` (`components/layout/chrome.ts`), which suppresses
`MarketingHeader` so the page can keep to its one call to action.

## Environment Variables

`gateway/.env.example` and the Zod schema in `gateway/src/config.ts` are the authoritative lists —
both carry inline comments. Don't duplicate them here; they drift. Frontend needs only
`VITE_GATEWAY_URL`.

The ones that bite:

- `AUTH_COOKIE_PREFIX` — **must differ per environment** (`nb` / `nb-staging`). Both are scoped to
  `.neurobound.tech`, so sharing a prefix means a staging login overwrites the prod session.
- `ENCRYPTION_KEY` — 64-char hex. Wrong length is a hard crash at startup, by design.
- `BETTER_AUTH_SECRET` — changing it signs everyone out. `BETTER_AUTH_URL` is the *gateway's* own
  origin (it mints the email links), not `FRONTEND_URL`.
- `PROMPTS_DIR` — deployed prompt artifact. Unset = the prompts compiled into the build.
- `RESEND_API_KEY` — unset means invite/reset links are logged, not sent. Fine locally.
- `AI_OPENAI_API_KEY` and friends — **unset in prod on purpose**; credentials are stored per tenant
  (see **AI Abstraction**). A "No API key for provider" error for a tenant with neither a stored key
  nor the platform fallback is expected behaviour, not a bug.
- Cartesia TTS vars are read only when `AI_TTS_PROVIDER=cartesia`. Voice resolution order is
  `AI_CARTESIA_VOICE_ID_<GENDER>_<LANG>` → `_<GENDER>` → `AI_CARTESIA_VOICE_ID`; see
  `services/ai/tts-voices.ts` and the config comments.

There is no `JWT_SECRET` and no bearer token anywhere — sessions are httpOnly cookies signed with
`BETTER_AUTH_SECRET`.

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

### Testing

There is no root `test` script — each workspace runs its own runner.

```bash
# Gateway — bun:test, files in gateway/test/*.test.ts
# config.ts is Zod-validated at import time and exits on a missing var, so the suite needs env
# present even though no test touches a DB or the network. Dummy values are fine:
#   ENCRYPTION_KEY=$(printf '0%.0s' {1..64}) BETTER_AUTH_SECRET=$(printf 'x%.0s' {1..40}) \
#   BETTER_AUTH_URL=http://localhost:3001 DATABASE_URL=postgres://u@localhost:5432/d \
#   CORS_ORIGIN=http://localhost:5173 FRONTEND_URL=http://localhost:5173 bun test test/
cd gateway && bun test test/                        # all
cd gateway && bun test test/coach-report.test.ts    # single file
cd gateway && bun test test/ --test-name-pattern "coach"   # single test by name

# Frontend — vitest + jsdom, files in frontend/src/__tests__/
cd frontend && bun run test                         # all, once
cd frontend && bun run test:watch                   # watch
cd frontend && bunx vitest run src/__tests__/LocaleContext.test.tsx   # single file
cd frontend && bunx vitest run -t "reconciles"      # single test by name
```

Gateway tests are unit-level and hit no database or network — they exercise pure helpers
(`interpolate`, coach prompt/report building, model-parameter mapping, TTS cache keys) and use
stubbed adapters for provider behaviour. Keep them DB-free; anything needing Postgres belongs in
a script, not `gateway/test/`.

Frontend tests use `frontend/vitest.config.ts` (not `vite.config.ts`), with `@` aliased to `src/`
and `src/test-setup.ts` as the setup file.

### Working on prompts

Prompt *text* is edited in the `sdr_rp_prompts` repo, never here and never in the admin UI (those
views are read-only). See that repo's `CLAUDE.md` for the 7 gate rules and the release flow.

```bash
# Fast local loop — point the gateway at the sibling checkout
PROMPTS_DIR=../sdr_rp_prompts/generated bun run dev:gateway
# after each edit: (cd ../sdr_rp_prompts && bun run build) && kill -HUP <gateway pid>

# Gate prompts against an unreleased contract from your working tree (offline)
bun gateway/scripts/export-prompt-contract.ts /tmp/contract.json
cd ../sdr_rp_prompts && CONTRACT_FILE=/tmp/contract.json bun run check

# Refresh the compiled-in fallback after a prompt release (deliberate, not automatic)
bun gateway/scripts/refresh-baseline.ts v2026.08.01-1

# One-time export of prompts out of a database (already done for prod)
cd gateway && bun --env-file=.env scripts/export-prompts.ts
```

Which prompts an environment is actually running: `curl -fsS <api>/health` → `promptsVersion`,
`promptsSource`, `lastPromptLoad`. A deploy that "did nothing" is almost always an artifact the
gateway rejected — `lastPromptLoad.errors` says why.

`kill -HUP` does not work on Windows (Git Bash terminates the process instead of delivering the
signal); restart the dev server there, or test the loader through `test/global-prompts.test.ts`.

## Production Deployment

- **Production**: https://neurobound.tech — Hetzner Cloud CPX22. Caddy terminates TLS, serves `frontend/dist` static, and proxies API calls to the gateway; PM2 runs the gateway daemon. Full runbook in `README.md`.
- **Auto-deploy**: push to `main` triggers `.github/workflows/deploy.yml` → SSH to server → `git reset --hard origin/main` → `bun install --frozen-lockfile` + `bun run build` → `pm2 startOrReload gateway/ecosystem.config.cjs --update-env` → health check.
- **Deploys apply migrations.** `deploy.yml` runs `bun scripts/migrate.ts` on the server (reading `PROD_DATABASE_URL` from `~/.pg-prod.env`) *before* the build, so a failing migration aborts the deploy with the previous release still serving. Never edit an already-applied migration — the runner checksums them and refuses.
- **Staging**: https://staging.neurobound.tech — a full parallel stack on the *same* server (own DB, own
  `gateway-staging` on port 3002, HTTP-basic-auth gated). Deployed only via manual
  `workflow_dispatch` on `.github/workflows/deploy-staging.yml` (inputs: `branch`, `reset`). Use the
  `deploy-staging` skill; prod is never touched by that flow. Set `AUTH_COOKIE_PREFIX=nb-staging`
  there — sharing the prod prefix on the same parent domain collides sessions.
- `compose.yml` at the repo root provides the **local development database**; it is not used in production.

## Key Decisions

- **No backend other than Gateway + Postgres** — keeps infra minimal
- **AI keys server-side only** — security baseline, enables usage tracking
- **Append-only usage_events** — auditability; never mutate logs
- **systemd timer for aggregates** — avoids an external cron service; pg_cron can't serve two databases in one cluster (`cron.database_name` is cluster-wide)
- **Fastify over Express** — better TypeScript support, built-in schema validation, faster
- **Self-hosted Postgres, one database per environment** — no vendor API in the hot path, and full control of migrations and backups
- **No RLS** — the database is not client-reachable, so isolation lives in the gateway's query layer. This trades a database backstop for simpler queries and puts the burden on review: a query without a `tenant_id` predicate is a leak

## Agent Instruction Layout

This file is the root ruleset and **wins over every other doc** despite the Claude-specific name —
it is vendor-neutral, and `AGENTS.md` exists only to route other agents (Codex, Cursor) here.

- **`docs/strategy/AGENTS.md`** — mandatory workflow for anything in the Service Quality Strategy
  (guardrails, testing, reports, definition of done). Read it before touching Train latency, TTS,
  resilience, or the assistant's Realtime lane. The folder is six files: `README.md` (state + delivery log),
  `roadmap.md` (decisions + open work), `measurements.md` (every recorded number),
  `operations.md` (live procedures), `testing-and-acceptance.md` (test register), `test-reports/`.
- **`.agents/skills/<name>/SKILL.md`** — reusable procedures (`train-eval`, `generate-eval`,
  `deploy-staging`, `agent-browser`). `.claude/skills/` symlinks to the first three, so a fix belongs
  in `.agents/`; `agent-browser` is a committed copy in both places — change both.
- **`CLAUDE.local.md`** — machine-local, git-excluded; never assume other collaborators have it.

Ground rules agents get wrong most often:

- **Files committed to this repo are English-only.** Chat can be any language; source, comments,
  docs, and commit messages cannot. (Locale JSON values are the obvious exception.)
- Branch off `main`; commit and push only when the user asks.
- Never edit an already-applied migration — `scripts/migrate.ts` checksums them and refuses.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
