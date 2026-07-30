# Train Opener Redesign + Prompt/Quality Runbook

**Created:** 2026-07-29 · **Branch:** `research/cartesia-tts-migration`
**Related:** [Cartesia go-live runbook](cartesia-go-live-runbook.md) ·
[migration plan](cartesia-migration-plan-2026-07-24.md) ·
[Phase B/B+ handoff](cartesia-phase-b-handoff-2026-07-28.md)

This file pins the work that came out of the 2026-07-29 live Cartesia test on staging: the opener
redesign (pre-recorded openers + fixed names), the prompt/quality items to verify and fix, and how it all
affects the migration strategy. It is a living checklist — update the status boxes as items land.

---

## 1. Live test findings (2026-07-29, staging, `AI_TTS_PROVIDER=cartesia`)

Voice map under test: Cartesia for en/de (both genders) + ru/uk **male**; OpenAI `marin` fallback for ru/uk
**female** (no Cartesia female voice exists there yet).

| Lang | Gender | Engine (expected) | Live verdict |
|---|---|---|---|
| EN | male | Cartesia | OK after 1st line; **opener female (B1)** |
| EN | female | Cartesia | OK |
| DE | male | Cartesia | OK after 1st line; **opener female (B1)**; slow; **DE STT → Russian (Q1)** |
| DE | female | Cartesia | OK; slow response (Q2) |
| RU | female | OpenAI marin | Understandable; **accent + word-drag (Q3, accepted)** |
| RU | male | Cartesia | OK; **"voice switches" = B1 opener** |
| UK | female | OpenAI marin | OK; accent + slight drag (Q3) |
| UK | male | Cartesia | OK; **opener female (B1)** |

**Engine health:** all `/ai/tts` returned 200, no `cartesia request failed`, no `falling back` errors in
logs → Cartesia itself is healthy; the ru/uk-female fallback runs silently as designed.

### Issues found

- **B1 — Opener of every persona speaks in the default female voice.** *(regression of the new gender feature)*
  Root cause: `handleStart` (`TrainPage.tsx`) calls `configureSession(config)` then `streamOpener(config)`
  in the same tick. TTS voice is derived from render state `session.persona?.gender`, which is still
  `undefined` at opener time (state/`sessionRef` update only after re-render) → `normalizeGender(undefined)`
  = `female`. Turn 2 onward renders fresh → correct voice. Explains all "female first line" + RU-male
  "voice switch" reports.
  **Fix:** prime the voice context from `config.persona` before the opener (imperative `voiceParamsRef` +
  `primeVoice()` in `useTtsQueue`, called in `streamOpener`), so the opener no longer depends on
  render-lagged state. ~10 lines, frontend only. **Superseded** by the pre-recorded opener (§2), but kept as
  the interim fix and as a safety net for the live-TTS turn path.
  **Status: ☑ done** (2026-07-29) — typecheck + `useTtsQueue.filler` test + lint green; deployed to staging
  and **retested — male openers now speak in the male voice from the first line.**

- **Q1 — German speech transcribed as Russian.** `/ai/transcribe` returned Russian text for German audio.
  **Wiring is correct** — the client sends the call `language` (`de`) as a Whisper hint
  (`gateway.ts` `transcribe` → `transcribe.ts` `data.fields.language`), and German is a valid setup option
  (`SetupScreen` offers en/de/ru/uk). So this is **STT model quality** on the spoken German (or a dropped
  hint on one call), not a routing bug. Low priority. Status: ☐ watch (add a Cyrillic guard for non-Slavic
  call languages, mirroring the existing CJK guard, if it recurs).

- **Q2 — Non-English response latency.** Logs: `/ai/chat/stream` 1.5–2.2 s, `/ai/transcribe` **0.7–3.8 s**
  (the variance/heaviness is in **STT**, not the LLM). This is STT + LLM, **not** TTS (Cartesia does not
  affect it). Hypothesis: STT on longer non-EN utterances dominates; LLM secondary (more tokens on
  Cyrillic/German). Mitigation = streaming STT (Phase 3) / tighter silence-chunking; perceived-latency:
  fillers (deferred) + pre-recorded openers.
  **Instrumentation:** `language` added to `/ai/transcribe` + `/ai/chat/stream` usage metadata
  (2026-07-29) so `sttMs` / `llmTtfbMs` / `llmTotalMs` are now sliceable by language.
  **Measurement deferred to prod** — no staging Supabase access for the operator; the pull procedure + query
  are pinned in §6, to run once this branch is merged and live on prod. Status: ☑ measurable (tagging live on
  staging), ☐ pull numbers (on prod, §6), ☐ mitigate.

- **Q3 — ru/uk female accent (marin).** Expected: `marin` is multilingual but has a mild Slavic accent and
  drags words. This is the accepted fallback tradeoff (no Cartesia female ru/uk voice). Future: source or
  clone a Cartesia female ru/uk voice to remove it. Status: ☐ future.

---

## 2. Opener redesign — pre-recorded openers + fixed names (PLAN)

**Goal:** replace the live LLM+TTS opener with a **pre-recorded audio clip per (language × gender)** that
uses a **fixed prospect name tied to each voice**, and **remove the user-entered prospect-name field**.

### Why
- No mis-pronounced names (TTS reading arbitrary user-typed names).
- Instant first line — removes the opener LLM+TTS latency (worst-felt on non-EN), advances the perceived-
  latency strategy.
- Deterministic voice identity per persona; sidesteps B1 (no live opener TTS).
- Lower per-call cost (no opener LLM/TTS call).

### Design
- **Name/opener map** (`frontend/src/features/train/openers.ts`): `IDENTITY[lang][gender] = { name, text }`.
  - `name` — a native proper name matched to the voice's language + gender (proposal below, needs sign-off).
  - `text` — the fixed opening line for that cell (localized), e.g. *"Hallo, hier ist {name}."* Used both
    to generate the clip and to seed the transcript.
- **Audio assets** (`gateway/assets/openers/<engine>/<lang>/<gender>.mp3`): generated by the train-eval
  skill's `generate-assets.mjs`, which POSTs the opener text to `/ai/tts` with `{ language, gender }`
  → routes through the live engine (Cartesia HD, or marin for ru/uk female). Same pipeline as fillers.
- **Call start** (`handleStart`): replace `streamOpener()` with `playPrerecordedOpener(config)`:
  1. append a fixed prospect turn (opener `text`, warmth 5) to the transcript;
  2. play the static clip on the shared `<audio>` element (no `/ai/chat/stream`, no live TTS);
  3. set state `active`. Subsequent turns use the live LLM path unchanged, with the fixed name in the persona.
- **Persona:** `config.persona.name` is set from the map by (language, gender); the LLM refers to itself
  consistently. Name input removed from `SetupScreen`; show the fixed name read-only so the rep knows who
  they are calling.
- **i18n:** opener `text` strings per language (`train` namespace or the openers module). Names are proper
  nouns, chosen per language, not translated.
- **Untouched:** resume flow (no opener); realtime mode (own opener + voice — separate follow-up).

### Fixed names (signed off 2026-07-29)

| Lang | Male | Female |
|---|---|---|
| EN | James | Sarah |
| DE | Lukas | Anna |
| RU | Дмитрий | Елена |
| UK | Олександр | Олена |

### Decisions (signed off 2026-07-29)
1. **Names** — ☑ approved (table above).
2. **Opener granularity** — ☑ one neutral opener per (lang, gender) = **8 clips**.
3. **Disabled fields** — ☑ only the **name** input is disabled. The name is shown in the gender selector as
   a labelled option, e.g. `Дмитрий (мужской)` / `Елена (женский)` — picking the gender picks the name.
   Title/company stay user-editable.

### Phasing
- P1: fix B1 (interim, live-TTS opener correct). **☑ done.**
- P2: name/opener map + `SetupScreen` name field removed + `playPrerecordedOpener` (no live opener call).
  **☑ done** — `openers.ts` (`OPENER_IDENTITY`), `playPrerecordedOpener` in `useStreamingTurn.ts` (falls back
  to the live opener on 404), served by `GET /ai/opener` (`gateway/src/routes/ai/train-assets.ts`). Name is
  fixed per (lang, gender) and shown in the gender selector as `Name (gender)`; title/company stay editable.
- P3: generate opener clips + commit assets (live step, needs key + spend — see §7).

---

## 3. Prompt / quality fix checklist

- ☑ **Transcription language** — verified wired (call language → Whisper hint); non-EN accuracy is model
  quality, not routing (Q1). `language` now recorded in STT + chat usage metadata for per-language analysis.
- ☐ **Prompt localization** — confirm Train prompts (`chat_system`, matrix, personality overlays) behave in
  the call language; the "thinks longer on non-EN" symptom suggests English prompts driving non-EN output.
- ☐ **Launch languages** — CLAUDE.md lists UI languages `en/ru/uk`; DE voices exist but is German a wired
  product/call language? Decide whether DE is in launch scope (affects Q1/Q2 priority and the opener set).
- ☐ **Perceived latency** — regenerate the gender filler bank; ship pre-recorded openers; re-measure
  turn-submit → first-sound on non-EN.
- ☐ **RU male consistency** — re-verify after B1 fix that the voice no longer changes between opener and
  later turns.
- ☐ **ru/uk female voice (future)** — source/clone a Cartesia female voice to drop the marin accent (Q3).

---

## 4. Strategy impact

- **Scope:** the opener redesign is a **Train-product** change (openers, personas, setup UI, i18n), not part
  of the TTS-engine migration. Recommend tracking it as a **post-go-live phase** ("Opener identity"), so it
  **does not block** the Cartesia merge. Cartesia can ship with the B1 fix; pre-recorded openers follow.
- **Advances Phase 2 (perceived latency):** an instant, pre-recorded first line is the strongest possible
  masking of STT+LLM+TTS TTFB on turn 0 — better than a filler.
- **Asset pipeline convergence:** openers and fillers are both static, `(lang, gender)`-keyed assets
  generated through the live gateway — reuse the filler-generation infra (train-eval skill's `generate-assets.mjs`).
- **Quality bar (plan §8):** fixed native names + Cartesia HD voices raise the naturalness ceiling; removing
  live name TTS removes a common mis-pronunciation failure mode.
- **Cost:** removes one LLM + one TTS call per call (the opener), on top of Cartesia's latency win.
- **Open risk:** less opener variety (fixed line per lang/gender). Acceptable for a trainer; can expand to
  per-call-type openers later if reps find it repetitive.

---

## 5. Execution status
1. **B1 opener fix** (`primeVoice`) — ☑ done, deployed to staging, retested (2026-07-29). Now the fallback
   path behind the pre-recorded opener.
2. **Language usage tagging** (STT + chat) — ☑ done, deployed to staging (2026-07-29). Enables §6.
3. **Pre-recorded openers + warmth fillers (code)** — ☑ done. Gateway serves both packs
   (`GET /ai/opener`, `GET /ai/filler`, `train-assets.ts`) picking the engine folder from `AI_TTS_PROVIDER`;
   fillers are now keyed by warmth (cold/neutral/warm) instead of personality/difficulty, tone baked via the
   new `/ai/tts` `warmth` field. Frontend: `openers.ts`, `playPrerecordedOpener`, warmth-bucketed
   `useFillerAudio`, `SetupScreen` fixed-name UI. Typecheck/lint/build/tests green both workspaces.
4. **Asset generation (live P3/§7)** — **done 2026-07-30.** Generated both packs (cartesia + openai) via the
   train-eval skill's `generate-assets.mjs` and committed `gateway/assets/{openers,fillers}/{cartesia,openai}/…`.
5. **Per-language latency pull** — deferred to prod (§6).

---

## 6. Per-language latency measurement (run on prod after merge)

**Why deferred:** the `language` usage tagging is live on staging, but the operator has no staging-Supabase
access to run the query. Run this once the branch is merged and live on prod (or whenever DB/dashboard
access is available), to turn the "non-EN feels slower" impression into numbers and target the fix.

**Prereq:** the language-tagging commit (`feat(usage): tag Train STT + chat turns with call language`) must
be deployed to the environment being measured. On prod, that means merged to `main` + deployed (tagging is
code, not a migration — no schema change needed for this).

**Step 1 — generate data.** In Train, run ~3 rep turns in each of `en`, `de`, `ru`, `uk` (any persona/gender;
speak a normal-length sentence per turn). Transcription rows carry `sttMs`; `call_turn` rows carry
`llmTtfbMs` / `llmTotalMs`; both now carry `language`.

**Step 2 — query** (prod psql over SSH — see README § Database → Direct SQL access). STT (`transcription` rows) and LLM (`call_turn` rows) split
out by language:

```sql
select
  metadata->>'language'                                              as lang,
  event_type,
  count(*)                                                           as n,
  round(avg((metadata->>'sttMs')::numeric))                         as avg_stt_ms,
  round(percentile_cont(0.5) within group (order by (metadata->>'sttMs')::numeric)) as p50_stt_ms,
  round(avg((metadata->>'llmTtfbMs')::numeric))                     as avg_ttfb_ms,
  round(avg((metadata->>'llmTotalMs')::numeric))                    as avg_llm_ms
from usage_events
where feature = 'train'
  and event_type in ('transcription','call_turn')
  and created_at > now() - interval '1 hour'   -- widen if the test run was earlier
group by 1, 2
order by 2, 1;
```

**Step 3 — read it.** Compare `en` vs `de`/`ru`/`uk`. Expected from the 2026-07-29 raw logs: the gap is in
**STT** (`avg_stt_ms`/`p50_stt_ms`), with LLM (`avg_llm_ms`) a smaller secondary. If confirmed, target STT:
streaming STT (Phase 3) or tighter silence-chunking; cap chat `maxTokens` only if `avg_llm_ms` is the driver.

---

## 7. Generate the opener + filler assets (live step) — DONE 2026-07-30

Both packs are static audio the gateway serves; generated once per engine and committed. Generated by the
**train-eval skill** (`.agents/skills/train-eval/scripts/generate-assets.mjs`) — it logs in with the test
user (cookie auth) and POSTs `/ai/tts`, routing through whatever engine the target gateway runs.

```bash
# ENGINE must match the target gateway's AI_TTS_PROVIDER (it labels the output folder).
# Cartesia pack — point at a Cartesia-engine gateway (e.g. staging):
ENGINE=cartesia node .agents/skills/train-eval/scripts/generate-assets.mjs
# OpenAI pack — needs an AI_TTS_PROVIDER=openai gateway (temporarily flip staging's flag, or target prod):
ENGINE=openai node .agents/skills/train-eval/scripts/generate-assets.mjs
```

- Run once per engine so both `gateway/assets/{openers,fillers}/{cartesia,openai}/…` exist, then commit them.
- Opener lines live in `frontend/src/features/train/openers.ts` (source of truth) and are duplicated in the
  generator — keep them identical or the spoken opener won't match the on-screen bubble.
- Spot-check for clipped clips (any `.mp3` under ~6 KB / ~0.4 s); re-generation is cache-identical, so fix
  with a fuller phrase (see the skill's SKILL.md).
- After committing assets: deploy-staging, then retest the 8 cells for a natural first line and
  warmth-reactive fillers (cold vs warm should audibly differ).

Both packs were generated + committed 2026-07-30 (cartesia + openai). Regenerate via the train-eval skill.
