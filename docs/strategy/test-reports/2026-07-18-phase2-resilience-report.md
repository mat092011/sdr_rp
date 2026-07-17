# Phase 2 Verification Report — 2026-07-18 (C1 filler · A4 TTS cache · E2 resilience · D2 instrumentation)

Date: `2026-07-17/18` (filler bank generated 07-17 via live gateway; verification run 07-17 evening → 07-18)
Author: agent (Claude Fable 5 orchestrating; UI train calls driven by a Claude Haiku subagent via agent-browser)
Phase / tasks: `2` — `P2-C1a/b`, `P2-E2a/b/c`, `P2-D2` (instrumentation only), `P2-GATE`
Environment: **local** — frontend `http://localhost:5173`, gateway `http://localhost:3001`, local Supabase;
AI provider = **local mock** (`OPENAI_BASE_URL` → Bun mock serving chat SSE / STT / TTS with real MP3s and an
800 ms artificial TTS TTFB). Branch `feat/phase-2-latency-resilience` (uncommitted at run time).
Prompt ref: n/a (no prompt changes in this phase).

## Method

- **Filler bank (C1 assets):** 192 MP3s (4 langs × {5 personalities × 3 difficulties + neutral} × 3
  variants, ~4.6 MB) generated 2026-07-17 by `gateway/scripts/generate-fillers.ts` in gateway mode —
  each file produced by `POST /ai/tts` on the **live prod gateway** (train-eval account), so every clip
  used the exact live `ttsInstructions()` path and tenant TTS key. 192/192 OK.
- **API fault injection (E2/A4):** scripted suite against the real local gateway with the mock provider's
  control endpoint (`failNext`, `stall`, `ttsDelayMs=800`). Local budget overrides:
  `AI_CHAT_TTFB_BUDGET_MS=3000`, `AI_CHAT_TOTAL_BUDGET_MS=8000` (prod defaults 5000/30000).
- **UI train calls (C1):** real browser calls (agent-browser, fake-media flags, Haiku subagent) with
  page-injected instrumentation logging every `<audio>` event and `/ai/*`+`/fillers/*` fetch timestamp.
  Pass 1: hands-free call (opener only — auto-submit does not trigger headless). Pass 2: walkie-mode
  rep turn (record 3 s → stop/submit). Raw logs in `.agents/skills/train-eval/runs/20260717-fillers/`
  (uncommitted).
- **Unit/integration:** `gateway/test/tts-cache.test.ts` (10), `gateway/test/chat-resilience.test.ts` (12),
  `openai-adapter.test.ts` (+2 per-request options), frontend `useTtsQueue.filler.test.ts` (5) +
  `useStreamingTurn.filler.test.ts` (4).

## Results

### A. E2 fault injection (10/10 scripted checks pass)

| Check | Result | Measured |
|---|---|---|
| Non-stream 502-once → retried to 200 | ✅ | 1 retry, `retryCount: 1` in `usage_events` |
| Non-stream 502×2 → typed envelope | ✅ | HTTP 502 `{code: AI_PROVIDER_REQUEST_FAILED, retryAfter: 3}`; `turnFailed: true` tracked |
| Non-stream stall → total budget | ✅ | HTTP 504 `{code: AI_PROVIDER_TIMEOUT, retryAfter: 3}` at 8028 ms (budget 8000); not retried |
| Stream 502-once → retried pre-first-token | ✅ | full token stream + `done`, no `error` event; warn logged |
| Stream 502×2 → typed SSE error | ✅ | `event: error` `{code, message, retryAfter}` (event names token/done/error unchanged) |
| Stream stall → TTFB budget | ✅ | `event: error` `AI_PROVIDER_TIMEOUT` at 3017 ms (budget 3000); not retried |
| Retry logging | ✅ | `warn` "chat turn: provider 5xx [before first token] — retrying once" per injected fault |
| Failure/retry metadata queryable | ✅ | `usage_events.metadata` rows: `retryCount` 0/1, `turnFailed: true`, `llmTotalMs` on failures |

No cross-provider fallback anywhere (per-tenant provider isolation rule) — double failure fails typed, UI
session stays alive (error message shown, call continues).

### B. A4 TTS cache

| Check | Result | Measured |
|---|---|---|
| Identical text+voice+instructions+model → cache hit | ✅ | miss **821 ms** → hit **7–12 ms**, byte-identical body (16 128 B) |
| `cacheHit` in `tts_generated` metadata | ✅ | DB rows: `cacheHit=false, ttsTtfbMs=805` → `cacheHit=true, ttsTtfbMs=1` |
| Distinct key per personality/difficulty (instructions) | ✅ | toned request re-generated (817 ms), no cross-tone hit |
| Truncated/oversized bodies never cached | ✅ | unit tests (`captureForCache`: error → no store; overflow → pass-through only) |
| LRU size cap + TTL + recency | ✅ | unit tests (byte-accounted eviction, `setSystemTime` TTL, LRU touch) |
| `await track()` before `reply.send` preserved | ✅ | code order unchanged (`tts.ts`) |

### C. C1 filler — UI rep turn (instrumented walkie-mode call, n=1 turn)

Timeline from `audio-log-turn.json` (page-clock ms):

```
775851  filler blob play          ← turn submit (before the submit-path /ai/transcribe at 775858)
775868  filler audibly playing    → turn-submit → first sound ≈ 17 ms   (target ≤ 500 ms)
776188  /ai/chat/stream (turn)
776404  /ai/tts #1 → done 776417  (13 ms — A4 cache hit, repeated mock reply text)
776419  filler emptied            ← cancelled 2 ms after real audio ready, after only ~568 ms
776424  real reply sentence 1 playing → ended 779448
779451  real reply sentence 2 playing → ended 780481
```

- Filler = preloaded neutral clip (manual call, no personality — matches live no-instructions TTS); the 3
  neutral variants preloaded in ~9 ms at call start.
- **No overlap possible and none observed:** single `<audio>` element (`audioElements: 1`), filler
  `emptied` before the real slot's `play`.
- Opener (pass 1) played **without** a filler, by design.
- Hard-cap (1.2 s) path not reached here (cache-hit made real audio near-instant) — covered by the
  fake-timer unit test and by design review.

### D. D2 instrumentation

`bargeInCount` wired end-to-end: `TrainPage.handleBargeIn` counter → `completeSession` usage →
`completeSchema` → `call_turn` completion metadata (precedent: `hintCount`). Not exercised in the
headless run (barge-in disarmed in walkie mode); RMS threshold tuning itself requires a human with
speakers — **P2-D2 remains manual-pending**.

### E. Quality gates

`bun run lint` / `typecheck` / `build` — green, both workspaces. Gateway `bun test`: 46/46.
Frontend Vitest: 27 tests — 25 pass; **2 pre-existing failures in `SuperAdminPage.test.tsx`
("useTenant must be used within TenantProvider") reproduce on clean `main`** — unrelated to this branch.

## Comparison vs locked 07-16 baselines

| Metric | 07-16 baseline (live prod) | This run | Note |
|---|---|---|---|
| Turn-submit → first audible sound | ≈ 3.8 s (chat p50 2.6 s + TTS TTFB p50 1.25 s; nothing audible before) | **≈ 17 ms** (filler; local, n=1 instrumented turn) | New headline metric (rework §2, target ≤ 0.5 s). Needs a prod-hardware confirmation run, but the mechanism is timing-insensitive: the filler is a local static asset seeded synchronously at submit. |
| Repeated-line TTS TTFB | p50 1246 ms client / 1006 ms server (every identical line re-paid full generation) | **7–12 ms on cache hit** (local; provider leg mocked at 800 ms) | Prod hit-latency will be network-bound (~tens of ms), not generation-bound. |
| Chat first-attempt 502 → dead turn | ~8 % dead turns, no retry | 502-once → invisible to user (retried); double-fail → typed retryable error | Expected dead-turn rate ~8 % → ~0.6 % (independent-failure assumption). |
| Provider stall | hangs the turn (no budget) | 504/typed SSE error at TTFB/total budget | Budgets: 5 s TTFB / 30 s total (prod defaults). |

## Verdict + follow-ups

- **C1: pass** (structural + timing evidence; ≤ 0.5 s met with 17 ms). Human perception A/B (P2-C1a) and a
  speakers/cross-browser listen of the filler↔real handoff still pending — the asset tone choice is an
  ear decision.
- **A4: pass** (hit/miss/eviction/metadata all verified; tenant-neutral key per rework §3.2).
- **E2: pass as re-scoped** by the 07-16 rework: retry-once + budgets + typed envelopes; cross-provider
  fallback and p95 alerting deliberately descoped (provider isolation rule; no notification path exists).
  Turn-hang/retry rate now queryable (`retryCount`/`turnFailed`) — needs prod traffic for P2-E2c (< 0.5 %).
- **D2: instrumentation shipped**, tuning manual-pending.
- Follow-ups: (1) after deploy, re-run the tts-probe protocol on prod to log real-world `cacheHit` rate and
  time-to-first-sound; (2) local-dev environment defect found (not this branch): local Supabase grants
  leave `service_role` without DML on public tables — fixed ad hoc via psql `GRANT`s; consider a
  grants migration or docs note; (3) local env fallback requires `settings.features.usePlatformAiKey=true`
  on the tenant — worth documenting in the local-setup README.

## Appendix — reproduction

- Mock provider + verification scripts preserved in the session scratchpad (`mock-openai.ts`,
  `phase2-verify.ts`); mock = Bun server on :4141 serving OpenAI-shaped chat SSE/STT/TTS with
  controllable faults; gateway pointed at it via `OPENAI_BASE_URL` env (SDK-native override).
- Local tenant needed `usePlatformAiKey: true` + `AI_OPENAI_API_KEY` env for credential resolution.
- UI evidence: `.agents/skills/train-eval/runs/20260717-fillers/{audio-log.json,audio-log-turn.json,ui-call.png,ui-turn.png}` (uncommitted).
