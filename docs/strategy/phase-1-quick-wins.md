# Phase 1 — Quick wins in the current architecture

> Part of [Service Quality Strategy](service-quality-strategy.md). Testing & sign-off: [testing-and-acceptance.md](testing-and-acceptance.md).

**Status:** ☐ Not started · ☐ In progress · ☑ **Done (closed 2026-07-16)** — all tasks live and verified or explicitly superseded; see close-out notes in [testing-and-acceptance.md](testing-and-acceptance.md) Phase-1 rows.
**Owner:** _TBD_ · **Target window:** ~1 week · **Depends on:** Phase 0 baselines locked (for latency attribution).
**Expected outcome:** voice-to-voice ~3.5 s → ~2 s; immediate naturalness bump; no architecture change.
> **Close-out note (2026-07-16):** the "~2 s" outcome was **not** reached — measured voice-to-voice ≈ 3.8 s, and both remaining segments are provider-side floors (chat ~2.6 s, TTS TTFB ~1.0–1.25 s), not gateway overhead. The latency goal is superseded by the perceived-latency program (filler + cache) and Phase-3 streaming — see [tts-strategy-rework-2026-07-16.md](tts-strategy-rework-2026-07-16.md).

---

## Goal

Land the cheap, high-leverage wins that fit the existing request/response pipeline: better STT/TTS models,
remove per-turn overhead, stop busting the prompt cache, and make models configurable. Nothing here changes
the transport or the prompt *content* (that's Phase 1.5).

## Scope

- **In:** model swaps (STT/TTS), model config + gemini fix, gateway hot-path caches, prompt-cache fix,
  warmth-parse telemetry, explicit mic constraints.
- **Out:** prompt-content edits, eval harness, filler audio, WebSocket transport, Cartesia (later phases).

---

## Tasks

### Task A0 — TTS `tts-1` → `gpt-4o-mini-tts` with tone instructions  ☐
- **Files:** `gateway/src/services/ai.service.ts` (`textToSpeech`, ~L390-406); caller `gateway/src/routes/ai/tts.ts`; request shape `frontend/src/api/gateway.ts` (`tts`/`ttsFetch`).
- **Current state:** `client.audio.speech.create({ model: 'tts-1', voice, input, response_format: 'mp3' })`; voice hardcoded default `nova`; no tone control.
- **Target state:** `model: 'gpt-4o-mini-tts'` (same OpenAI SDK, same MP3 wire format → frontend untouched). Add an optional `instructions` string built from `personality` + `difficulty` and threaded from the chat/call config to the TTS request (e.g. *"busy, skeptical VP on a phone call; clipped, flat, occasionally impatient"*).
- **Implementation notes:**
  - Keep MP3 so `useTtsQueue` (`MS_MIME='audio/mpeg'`) is unchanged.
  - Map difficulty (1 warm / 2 realistic / 3 brutal) × personality → a short instruction phrase; a static lookup is fine for now (persona→voice map is Phase 3).
  - Extend `tts_generated` metadata with `model` and (later) `instructions` hash for analysis.
- **Risks:** `gpt-4o-mini-tts` TTFB may differ from `tts-1` — measure `ttsTtfbMs` before/after. Instruction text is billed as input; keep it short.
- **Acceptance:** same text sounds clearly more natural; tone shifts audibly between warm and brutal; `ttsTtfbMs` not materially worse; barge-in + sentence streaming still work.
- **Tests:** manual live-call A/B (warm vs brutal voice), `ttsTtfbMs` before/after from Latency tab, cross-browser playback smoke.

### Task C4 — STT `whisper-1` → `gpt-4o-mini-transcribe` (fallback path)  ☐
- **Files:** `gateway/src/services/ai.service.ts` (`transcribe`, ~L362-388; model string at L376).
- **Current state:** `model: 'whisper-1'`, `temperature: 0`, optional `language`; min-bytes guard + CJK hallucination filter.
- **Target state:** `model: 'gpt-4o-mini-transcribe'`. Keep the `language` hint, min-bytes guard, and CJK filter exactly as-is.
- **Implementation notes:** this is the *fallback* path (Web Speech is primary), so the everyday happy path is unaffected; the win shows up on non-Chrome / Web-Speech-empty turns and on de/pl/uk.
- **Risks:** confirm the model accepts the existing `File`/`audio/webm` upload and the `language` + `temperature` params; verify response shape still exposes `.text`.
- **Acceptance:** fallback transcripts are at least as accurate as whisper-1, `sttMs` ≤ before, guards still drop silence/CJK garbage.
- **Tests:** unit/integration on `transcribe()` with a known clip; manual call forcing the fallback path (disable Web Speech); `sttMs` before/after.

### Task C2 — Gateway hot-path caches (audit P1–P3)  ☐
- **Files:** `gateway/src/plugins/auth.plugin.ts:35` (user lookup), `gateway/src/plugins/tenant.plugin.ts:16` (tenant lookup), `gateway/src/services/train-prompts.service.ts:34` (`getTrainPrompts`), `gateway/src/services/ai-prompts.service.ts:50` (`getAiPrompts`), `gateway/src/services/ai.service.ts:16` (`resolveApiKey` + SDK client construction).
- **Current state:** every request runs 2 sequential Supabase queries (user, tenant); every AI turn additionally reads prompts (1–2 queries) and `tenant_ai_keys` (+ AES `decrypt`) and constructs a fresh SDK client.
- **Target state:**
  - In-memory **LRU** for `user`+`tenant` keyed by `sub`, TTL 30–60 s; invalidate on user/tenant update.
  - In-memory **TTL cache** (≈5 min) for `getTrainPrompts(tenantId)` and `getAiPrompts()`; bust in the prompt upsert paths (or rely on TTL).
  - **Decrypted-key cache** per `(tenantId, provider)` (TTL ~5 min, bust on `setTenantAiKeys`) + **reuse SDK client instances** keyed by resolved key.
- **Implementation notes:** keep caches process-local (no Redis); a short TTL is the simplest correctness story. `is_active`/`role` already in the JWT for non-revocation-critical checks.
- **Risks:** stale tenant/role after an admin change within the TTL window — keep TTL short and bust on the known mutation paths. Don't cache across tenants.
- **Acceptance:** N turns of one call cause ≤ 1 read each of users/tenants/train_prompts/tenant_ai_keys within the TTL; no repeated `decrypt`; measurable per-turn latency drop.
- **Tests:** integration test asserting query counts within TTL (mock Supabase / count calls); `llmTtfbMs`/`aiMs` before-after; manual multi-turn call.

### Task B3 — Stop busting the prompt cache  ☐
- **Files:** `gateway/src/routes/ai/chat.ts` (`buildChatPromptParts`, warmth note appended to `systemPrompt` ~L67-79).
- **Current state:** `[CURRENT_WARMTH: x.x]` is concatenated onto the **system prompt**, so the growing history after it never matches OpenAI's automatic prefix cache.
- **Target state:** keep the system prompt **byte-stable** for the whole call; deliver the warmth note *after* the history — either a second `system`-role message immediately before the final user turn, or prepended to the user message content. Still injected programmatically (spoof-proof).
- **Implementation notes:** message order becomes `[stable system][history…][warmth note as system or user-prefix][user message]`. OpenAI accepts system messages mid-array. For the Anthropic path, add `cache_control` breakpoints later (Phase 3 / when Anthropic becomes a Train option).
- **Risks:** verify the model still treats the warmth note as authoritative when it's not in the system block — sanity-check warmth behavior after the move.
- **Acceptance:** repeated turns in one call show cache reads (lower input cost / faster TTFT after turn 1); warmth escalation behavior unchanged.
- **Tests:** inspect OpenAI usage for cached-prefix reads across turns; eval-harness warmth check (Phase 1.5) shows no regression; `llmTtfbMs` trend over a call.

### Task B1a — Model config + fix deprecated gemini  ☐
- **Files:** `gateway/src/services/ai.service.ts` (model strings: `gpt-4o-mini` L84/L252, `claude-sonnet-4-6` L113/L284, `gemini-1.5-flash` L132/L160/L317/L346); `gateway/src/config.ts` (Zod env).
- **Current state:** chat/coach models hardcoded; `gemini-1.5-flash` used in 4 sites and is deprecated.
- **Target state:**
  - Add `TRAIN_CHAT_MODEL` and `COACH_MODEL` env vars (Zod-validated), **defaulting to today's `gpt-4o-mini`** so nothing changes silently. Thread them into `chatComplete`/`chatCompleteStream`/coach.
  - Replace `gemini-1.5-flash` with the current supported Gemini Flash model in all 4 sites.
  - (Optional, sets up Phase 1.5) per-provider model map so the A/B can switch with an env change.
- **Risks:** confirm the replacement Gemini model id is current at implementation time; keep the OpenAI/Anthropic defaults unchanged until the A/B (B1b) decides.
- **Acceptance:** changing `TRAIN_CHAT_MODEL` switches the Train model with no code change; Gemini path works on a supported model; defaults unchanged.
- **Tests:** unit test that config drives the model arg; manual call on each provider; typecheck/build.

### Task B2a — WARMTH parse telemetry  ☐
- **Files:** `gateway/src/routes/ai/chat.ts` (warmth regex ~L105-108 and L168-171; `track()` metadata ~L119 / L185).
- **Current state:** warmth is regex-extracted from model text; a miss silently yields `delta = 0`; no metric.
- **Target state:** add `warmthParsed: boolean` (true when the regex matched) to the `call_turn` metadata so per-model/provider miss-rate is queryable next to latency.
- **Risks:** none material; one boolean.
- **Acceptance:** `usage_events` for `call_turn` carry `warmthParsed`; a query can compute miss-rate by provider/model.
- **Tests:** data-validation query after a call; feeds the Phase 1.5 model decision.

### Task D1 — Explicit mic constraints (both getUserMedia sites)  ☐
- **Files:** `frontend/src/features/train/useAudioRecorder.ts:85`, `frontend/src/features/train/useBargeIn.ts:54`.
- **Current state:** both call `getUserMedia({ audio: true })` with browser-default processing.
- **Target state:** `getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })` in **both**.
- **Implementation notes:** the barge-in monitor's mic is the critical one — it's open *during* TTS playback, so without AEC the prospect's own voice re-enters STT (garbage turns) and trips the RMS detector.
- **Risks:** some browsers ignore constraints; verify on Chrome + Safari. AEC can slightly clip very quiet speech — fine for a phone-call sim.
- **Acceptance:** fewer self-trigger barge-ins during playback; cleaner fallback transcripts; no regression in normal capture.
- **Tests:** manual call with speakers on (not headphones) to provoke echo; cross-browser smoke; barge-in false-trigger count (manual).

---

## Recommended testing for this phase (summary)

| Test type | Applies to | Notes |
|---|---|---|
| Unit / integration (gateway) | C4, C2, B1a, B2a | model arg wiring, cache query-counts, transcribe shape |
| Latency benchmark (before/after) | A0, C4, C2, B3 | from the Latency tab vs the Phase-0 baseline table |
| Manual live-call (exploratory) | A0, B3, D1 | tone shift, warmth behavior, echo/barge-in |
| Cross-browser audio smoke | A0, D1 | Chrome + Safari at minimum |
| Data validation (DB queries) | B2a, C2 | metadata fields populated; query counts |
| Cost check | A0, C4, B3 | `usage_events` cost/call trend |

## Success criteria (phase DoD)

- [x] `gpt-4o-mini-tts` live with persona/difficulty tone (measured 07-16; 0 errors in 74 probes, instructions latency-free). Human ear-rating of naturalness/tone folded into the Phase-1.5 TTS-audition (samples: `runs/20260716-160352/tone-*.mp3`).
- [x] `gpt-4o-mini-transcribe` on the fallback path — live e2e 07-16: word-perfect transcript, `language`+`temperature:0` accepted (Finding 6 closed). No whisper-1 baseline exists; 1.31 s round-trip recorded as first baseline. Guards unchanged since review.
- [x] Hot-path caches in place (code-verified post-refactor: `userCache`/`tenantCache`/credentials cache). Query-count integration test not built — documented skip (P1-C2).
- [x] Warmth note moved out of the system prompt (`train-prompt-builder.ts:54`, injected after history). Prefix-cache reads unobservable without provider-dashboard access (P1-B3a ⏭️); warmth behavior check superseded by B7 (punish-only defect predates/dominates).
- [x] Model config live — superseded by provider-neutral `AI_TRAIN_MODEL`/`AI_COACH_MODEL` (`2aeb22a`); Gemini path removed entirely; live call confirms config-driven model.
- [x] `warmthParsed` telemetry flowing (both handlers; 35/35 turns parsed in the 07-16 run).
- [x] Explicit mic constraints in both sites (code-verified; speaker/echo human test deferred to P2-D2).
- [ ] ~~Latency moved measurably toward ~2 s~~ — **not met and closed as superseded**: measured ≈ 3.8 s, floors are provider-side (see close-out note above).
- [x] `lint` / `typecheck` / `build` green (2026-07-16, both workspaces); prod migration N/A (no schema change).

## Work log

| Date | Who | Task | Result / measurement |
|---|---|---|---|
| 2026-06-17 | code-review | All | Implementation review of the working-tree changes — see below. |
| 2026-07-16 | agent (train-eval) | A0 | First live TTS measurement: client-side TTFB p50 1246 ms / p95 1948 ms (n=74), 0 errors, `instructions` latency-free, short replies don't stream (`ttfb==total`). A0's ≤ 300 ms expectation re-baselined — see [tts-strategy-rework-2026-07-16.md](tts-strategy-rework-2026-07-16.md) and [report](test-reports/2026-07-16-phase1.5-stress-test-report.md). |
| 2026-07-16 | agent | C4 | Finding 6 live-verified on prod: known clip (TTS→opus/webm) → `/ai/transcribe` (`language=en`) → word-perfect `.text`; 1.31 s round-trip. |
| 2026-07-16 | agent | Phase close-out | Gates green (lint/typecheck/build). All tasks verified live, code-verified, or documented-superseded; result rows filled in testing-and-acceptance. ~2 s latency goal closed as not-met/superseded (provider floors: chat 2.6 s + TTS 1.0–1.25 s ≈ 3.8 s). |

## Implementation review (2026-06-17, working tree vs HEAD)

**What landed as planned:** A0 (`gpt-4o-mini-tts` + persona/difficulty `instructions`), C4 (`gpt-4o-mini-transcribe`), C2 (LRU/TTL caches for user, tenant, train-prompts, ai-prompts, decrypted keys + reused OpenAI/Anthropic SDK clients, with busts on the known mutation paths), B3 (warmth note moved out of the byte-stable system prompt — OpenAI gets a mid-array system message, other providers get it prepended to the final user turn), B2a (`warmthParsed` on both chat handlers), D1 (explicit mic constraints in both `getUserMedia` sites). Plus an unplanned but welcome pino `redact` config for AI keys / auth headers.

### Findings

1. **🔴 HIGH — Train chat & coach send an OpenAI model id to every provider (regression).** ✅ **Fixed 2026-06-17** — both routes now apply the env override only when `provider === 'openai'`; non-OpenAI tenants fall back to `DEFAULT_CHAT_MODELS[provider]`.
   [chat.ts](../../gateway/src/routes/ai/chat.ts#L116) (both `/ai/chat` and the streaming handler) and [coach.ts](../../gateway/src/routes/ai/coach.ts#L61) now always pass `config.TRAIN_CHAT_MODEL` / `config.COACH_MODEL` (default `'gpt-4o-mini'`) into `chatComplete`/`chatCompleteStream`. In [ai.service.ts](../../gateway/src/services/ai.service.ts#L116) `model = options.model ?? DEFAULT_CHAT_MODELS[provider]`, so the new per-provider `DEFAULT_CHAT_MODELS` map is bypassed for these two routes. For a tenant whose `aiProvider` is `anthropic` or `gemini`, the OpenAI model id `gpt-4o-mini` is sent to the Anthropic/Gemini API → invalid-model error → the call turn / coaching report fails. Previously the per-provider model was hardcoded and correct. `generate-emails`, `campaign-chat`, `sequences` are unaffected (they omit `model` and resolve correctly). **Fix:** apply the env override only when `provider === 'openai'` (or make the vars per-provider, or ignore the override when it doesn't match the provider and fall back to `DEFAULT_CHAT_MODELS[provider]`). Contradicts the task B1a acceptance criterion "defaults unchanged" for non-OpenAI providers.

2. **🟡 LOW — Gemini SDK client still rebuilt per call.** ✅ **Fixed 2026-06-17** — added `getGeminiClient()` and reuse the `GoogleGenerativeAI` instance from `sdkClientCache` (cache type widened to include it) in both `chatComplete` and `chatCompleteStream`.

3. **🟡 LOW — `sdkClientCache.clear()` over-invalidates.** ✅ **Fixed 2026-06-17** — replaced the route's `clear()`/loop with `invalidateTenantAiCache(tenantId)`, which deletes only the affected tenant's decrypted keys + their SDK clients (keyed by old key). `apiKeyCache`/`sdkClientCache` are no longer exported — invalidation is encapsulated in the service.

4. **🟡 LOW (latent) — shared mutable tenant context.** [tenant.plugin.ts](../../gateway/src/plugins/tenant.plugin.ts#L65) assigns the same cached `TenantContext` object reference to `request.tenant` for every request within the 45 s TTL. No code mutates it today, so it is safe now, but any future in-place edit of `request.tenant`/`.settings`/`.demoLimits` would corrupt the entry for all concurrent requests of that tenant. Consider freezing or returning a shallow copy.

5. **🟡 LOW (maintainability) — duplicated TTS model literal.** ✅ **Fixed 2026-06-17** — exported `TTS_MODEL` from `ai.service.ts` as the single source of truth; both `textToSpeech` and the `/ai/tts` usage metadata now reference it.

6. **⚪ VERIFY (not a confirmed bug) — STT param compatibility.** `gpt-4o-mini-transcribe` is stricter than `whisper-1`; confirm with a live fallback-path test that it accepts `temperature: 0` + `language` and still returns `.text` (task C4 listed this as a risk).

**Status note:** Findings 1, 2, 3, 5 fixed (gateway typecheck green). Finding 4 left as a documented latent risk (no current mutation of `request.tenant`); Finding 6 is a live-test verify item. Run `lint`/`build` before sign-off.

## Handoff (2026-06-17)

**State:** All Phase 1 code is implemented in the working tree (not yet committed) and has passed a code review. Findings 1, 2, 3, 5 are fixed; gateway `typecheck` is green. Tasks A0, C4, C2, B3, B1a, B2a, D1 are all coded.

**Before sign-off (DoD not yet met):**
1. Run `npm run lint` + `npm run build` (only `typecheck` has been run).
2. **Live-verify Finding 6** — confirm `gpt-4o-mini-transcribe` accepts `temperature: 0` + `language` on the fallback path and still returns `.text` (force-disable Web Speech to hit it).
3. **Record latency** (A0/C4/C2/B3) from the Latency tab vs the Phase-0 baseline — the headline "~3.5 s → ~2 s" goal is unmeasured. Fill the Work log + check the DoD boxes.
4. Manual live-call A/B: tone shift warm vs brutal (A0); warmth escalation unchanged after the B3 move; echo/barge-in with speakers on (D1); cross-browser audio smoke (Chrome + Safari).
5. Verify OpenAI prefix-cache reads across turns (B3) and `warmthParsed` flowing in `usage_events` (B2a).

**Known low-severity leftover:** Finding 4 (latent shared-mutable `request.tenant` in `tenant.plugin.ts`) — safe today, add `Object.freeze`/shallow-copy if any handler ever mutates `request.tenant`.

**No schema changes** — prod migration N/A. After commit, run `graphify update .`.

## Open questions / backlog

- Persona→voice map and telephony profile are **Phase 3** (A2/A3), not here — A0 only swaps the engine + tone.
- Cache busting on prompt edits vs TTL-only — start with TTL; add explicit bust if admins report staleness.
