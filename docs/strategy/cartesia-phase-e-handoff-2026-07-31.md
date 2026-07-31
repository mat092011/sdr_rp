# Cartesia Migration — Phase E Handoff

**Date:** 2026-07-31 · **Branch:** `research/cartesia-tts-migration` · **Status:** **code done**
(gateway 103 + frontend 62 tests, typecheck / lint / build all green; migration `0005` applied and
re-verified idempotent on a local Postgres) · **live acceptance pending** (force-overflow, TTL reclaim,
idle lifecycle by ear in four languages — a separate session, as with Phase C)
**Plan:** [cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md) (§5 Phase E, §6 concurrency/fallback, §9 checklist) ·
[phase-3-realtime-transport.md](phase-3-realtime-transport.md)
**Prior:** [Phase C](cartesia-phase-c-handoff-2026-07-31.md) (WS streaming) ·
[Phase B + B+](cartesia-phase-b-handoff-2026-07-28.md) (per-tenant creds, gender/language voice map — Phase E's stated prerequisite)

---

## What shipped

**Phase E — HD-audio channel admission control and the idle lifecycle.** Cartesia's Scale tier caps
concurrent TTS streams (15). Until now `AI_TTS_PROVIDER` was a single global value, so the call that
crossed the cap did not degrade — it failed. The engine is now a **per-call, server-authoritative
decision**: reserved at call start under a per-tenant advisory lock, pinned on the `call_sessions` row,
and re-resolved server-side for every utterance. A call over the cap runs on the Standard engine
(OpenAI), which is *cheaper* per minute — the cap is a quality boundary, not a spend one. The
designed-silence UX (check-in → sign-off → hang up) closes the loop by ending calls that nobody is on.

**Nothing changes for an OpenAI-only deployment.** With `AI_TTS_PROVIDER=openai` every call pins
`openai` and the whole feature is inert; with Cartesia active and no tenant override, the default cap is
15, matching the Scale tier.

### Architecture (decisions vs the plan sketch)

- **E0 — a per-request engine override was a missing prerequisite.** The plan assumed `/ai/tts` could be
  made "session-aware", but the facade read the provider from a module-level constant
  (`capabilityProviders.speech`). `TtsSynthesisOptions` gained an optional `engine`, honoured by both
  `synthesizeSpeech` and `synthesizeSpeechStream`. Everything downstream then falls out correctly: with
  `engine: 'openai'`, `standardSpeechProvider()` returns undefined (primary === fallback), so the
  fallback and `noHdVoice` branches become no-ops instead of needing special cases.
- **The client never names an engine — only a call.** `/ai/tts` and `/ai/tts/stream` take an optional
  `callSessionId`; the engine comes from the row. `ttsRequestSchema` has no engine field and `z.object`
  strips unknown keys, so a request carrying `engine: 'cartesia'` is silently ignored rather than
  honoured. This is asserted in a test, not just intended.
- **Admission is one advisory-locked transaction.** Counting outside a lock would let N simultaneous
  starts each observe `cap - 1` free channels and all admit. `reserveChannel` takes
  `pg_advisory_xact_lock(<ns>, hashtext(tenant_id))`, counts, decides, and upserts inside the same
  transaction. This is the first advisory lock and the first Kysely transaction in `gateway/src`; the
  namespace argument keeps it from ever colliding with a future one.
- **The count excludes the caller's own active row.** The partial unique index
  `idx_call_sessions_one_active` allows one active row per user, and a start replaces it — counting it
  would make a rep who restarts a call compete with themselves for a channel.
- **Reclaim is count-only; `status` is never rewritten.** A channel is free once `last_seen_at` falls
  outside `AI_HD_CHANNEL_TTL_MS`. A sweeper that marked stale rows `completed` would have silently
  destroyed the resume-draft feature, which depends on `active` rows surviving for days.
- **E2b — the pre-recorded packs follow the pinned engine, which the plan did not cover.**
  `/ai/opener` and `/ai/filler` chose their folder from the global `AI_TTS_PROVIDER`. Under per-call
  pinning that meant a Standard-tier call would open with a Cartesia-voiced clip and then reply in the
  OpenAI voice — precisely the mid-call timbre jump the "the rep notices nothing" rule exists to prevent.
  Both routes now take the same optional `callSessionId`.
- **E5 — the idle lines are a static gateway module, not `train_prompts` rows** (decided with the user
  before implementation). No prompt key in this product carries a language axis — prompts are English
  prose that instruct the model via `{{language}}` — while the repo's existing *per-language prospect
  utterances* (the openers) are a static map in `frontend/.../train/openers.ts`. `train_prompts` also has
  no seeded rows in the repo at all, and new keys would be invisible in the admin UI (the precedent being
  `chat_personality_*`). The wire shape is just text in the start response, so promoting these to
  admin-editable rows later is a gateway-only change. Russian and Ukrainian lines deliberately avoid
  first-person past-tense verbs, which inflect by speaker gender — a guard test enforces it.
- **The sign-off is heard before the call ends.** Tearing the audio down in the same tick that enqueued
  the sign-off would have made it inaudible, so the hangup waits for the TTS queue to drain (with a 15 s
  safety net if the sign-off never produces audio).
- **The silence clock measures the rep only.** A prospect turn — including the nudge itself — never
  resets it, or a talkative prospect could keep a dead call alive indefinitely.
- **The Realtime lane is deliberately untouched.** It speaks through OpenAI's speech-to-speech model,
  never calls `/ai/tts`, and already instructs the model to react to silence in character
  (`buildRealtimeInstructions`). Its reservation pins `openai` and consumes no channel; the idle
  lifecycle stays off there.
- **A failed reservation is not a failed call.** The client logs and continues on the globally configured
  engine with no idle lifecycle — the pre-Phase-E behaviour — rather than refusing to start a call.

## Files touched

| Area | File | Change |
|---|---|---|
| Schema | `db/migrations/0005_call_session_hd_channels.sql` | **New.** `call_sessions.tts_engine` (CHECK, nullable) + `last_seen_at`; partial index for the admission count. Schema only — no seeded rows. |
| DB types | `gateway/src/types/db.ts` | `PinnedTtsEngine`; `CallSessionTable` += `tts_engine`, `last_seen_at`. |
| Registry | `gateway/src/services/train/hd-channels.service.ts` | **New.** `hdConcurrency` · pure `decideEngine` · advisory-locked `reserveChannel` · `touchChannel` · `resolveSessionEngine` (tenant+user+session-keyed memo) · `forgetSessionEngine`. |
| Idle lines | `gateway/src/services/train/idle-lines.ts` | **New.** `IDLE_LINES` (en/de/ru/uk × nudge/signOff × persona × difficulty) + `resolveIdleLine` with personality→default and language→en fallbacks. |
| Facade | `gateway/src/services/ai/ai-api.service.ts` | `TtsSynthesisOptions.engine`; both synth entry points honour it. |
| Routes | `gateway/src/routes/ai/call-sessions.ts` | `POST /ai/call-session/start` (reserve + `call_started` usage + idle payload) · `POST /ai/call-session/heartbeat` · `persona.gender` now persisted · `abandoned` in completion usage. |
| Routes | `gateway/src/routes/ai/tts.ts` · `tts-stream.ts` | `callSessionId` in the shared schema; engine resolved server-side and passed to the facade. |
| Routes | `gateway/src/routes/ai/train-assets.ts` | Opener/filler pack follows the pinned engine. |
| Config | `gateway/src/config.ts` · `.env.example` | 4 new vars (below). |
| Types | `gateway/src/types/index.ts` | `TenantSettings.hdAudio`; usage metadata += `ttsEngine`, `audioTier`, `hdChannelsInUse`, `abandoned`. |
| API client | `frontend/src/api/gateway.ts` | `trainSessionApi.startSession/heartbeat`; `CallSessionStart`; `callSessionId` in `TtsParams`/`ttsBody`, opener and filler queries; `persona.gender` in the snapshot. |
| Call state | `frontend/src/features/train/useCallSession.ts` | `callSessionId` + `audioTier` on the session; `applyReservation`. |
| Hooks | `frontend/src/features/train/useCallHeartbeat.ts` · `useIdleCallLifecycle.ts` | **New.** 30 s heartbeat; rep-silence clock with nudge/hangup callbacks. |
| Train page | `frontend/src/features/train/TrainPage.tsx` | Reserve before the opener (and on resume); `finishCall({ abandoned })`; sign-off-then-end sequencing; heartbeat + idle wiring. |
| Train plumbing | `useTtsQueue.ts` · `useStreamingTurn.ts` · `useFillerAudio.ts` | `callSessionId` threaded through the queue, `primeVoice`, the opener fetch, and the filler preload. |
| Admin UI | `frontend/src/features/admin/components/EditTenantModal.tsx` | "HD audio channels" field, writing fully-merged `settings`. |
| Types | `frontend/src/types/index.ts` | `TenantSettings.hdAudio` mirror. |
| Tests | `gateway/test/hd-channels.test.ts` (10) · `gateway/test/idle-lines.test.ts` (7) · `frontend .../useIdleCallLifecycle.test.ts` (6) · `useCallHeartbeat.test.ts` (6) · `useTtsQueue.streaming.test.ts` (+2) | Admission policy, cap resolution, schema contract, line table + fallbacks + gendered-verb guard, timers, id forwarding. |

## New env vars (all defaulted — an OpenAI-only deployment is unaffected)

| Var | Default | Notes |
|---|---|---|
| `AI_HD_AUDIO_DEFAULT_CONCURRENCY` | `15` | Cartesia Scale tier. Per-tenant override: `settings.hdAudio.concurrency`. `0` pins every call to Standard — the deterministic way to exercise overflow. |
| `AI_HD_CHANNEL_TTL_MS` | `90000` | A channel unseen this long is counted free. 3 missed 30 s heartbeats. |
| `AI_IDLE_NUDGE_MS` | `45000` | Rep silence before the prospect checks in. `0` disables the nudge. |
| `AI_IDLE_HANGUP_MS` | `90000` | Rep silence before the prospect signs off and the call ends. Equal to the channel TTL by design. `0` disables auto-hangup. |

## Verification done (no live Cartesia calls)

- Gateway `bun test test/` — **103 pass** (87 pre-Phase-E, unmodified, plus 16 new); `typecheck` / `lint` / `build` clean.
- Frontend `vitest` — **62 pass** (48 pre-Phase-E plus 14 new); `typecheck` / `lint` / `build` clean.
- Migration `0005` applied to a local Postgres; re-run reports "No pending migrations" (checksum ledger);
  `\d call_sessions` confirms the CHECK, the two columns, and the partial index.
- **Registry exercised against real Postgres** (throwaway row, cleaned up): the advisory-lock statement
  resolves (the `pg_advisory_xact_lock(int,int)` overload was the risky part of the parameter typing); a
  second reserve for the same user reuses the single active row instead of violating
  `idx_call_sessions_one_active`; a heartbeat for another user's session returns false; the jsonb persona
  and `warmth_score` round-trip correctly.
- **Cross-tenant check caught a real defect during verification.** The engine memo was first keyed by
  session id alone, so a warmed entry answered a request whose tenant/user predicate the database would
  have rejected — a cache quietly undoing the isolation the query enforces. The key now carries tenant
  and user; a foreign-tenant lookup now resolves to `undefined` (i.e. the global engine), verified
  against the local DB. There is no unit test for this: gateway tests are DB-free by design, and this
  path needs a row.

## Live steps that gate enablement (a separate session)

1. **Deploy to staging** and set `settings.hdAudio.concurrency` on the test tenant (or leave it at the
   default 15). Staging is already `AI_TTS_PROVIDER=cartesia`.
2. **Force-overflow:** cap `= 2`, drive 3 concurrent calls (train-eval). Call 3 must be Standard, calls
   1–2 must stay HD, and **neither may switch mid-call**. Check `call_started` usage for `audioTier` and
   `hdChannelsInUse`.
3. **Engine pin is server-authoritative:** send `/ai/tts` with a forged `engine: 'cartesia'` on a
   Standard-pinned session — usage must still show the OpenAI provider.
4. **Leak/TTL:** kill a tab mid-call; its HD channel must be counted free within ~90 s, and the draft
   must still be resumable (status untouched).
5. **Idle lifecycle by ear, en/de/ru/uk:** stop speaking → check-in at ~45 s in the prospect's voice on
   the pinned engine → sign-off + `completed` + channel released at ~90 s; usage carries `abandoned`.
   Confirm the ru/uk lines sound right for **both** prospect genders.
6. **Asset packs:** a Standard-pinned call must play Standard-voiced opener and fillers — no timbre jump
   into the live reply.

## Intentionally NOT in Phase E

- **Phase D** (browser-direct `access_token` streaming) — still gated on the Phase C staging latency
  numbers: it is only worth building if the gateway hop proves a meaningful latency tax, and that
  measurement has not been taken.
- **A per-tenant admin toggle for `streamingTts` / `realtimeTrain`** — both remain SQL-only, as before.
  Phase E adds only the setting it needs (`hdAudio.concurrency`).
- **Idle lifecycle on the Realtime lane** — it handles silence in-model and holds no channel.
- **Server-side idle enforcement** — the 90 s TTL is the backstop for a dead client; the nudge/hangup UX
  itself is client-driven, as designed in plan §5 E4.
- **Cross-tenant channel pooling** (one Enterprise account with per-tenant sub-limits) — plan §10 Q1
  lists it as a future cost option; the per-tenant Scale account is what shipped.
