# Phase 1.5 — Realism pack + eval harness

> Part of [Service Quality Strategy](service-quality-strategy.md). Testing & sign-off: [testing-and-acceptance.md](testing-and-acceptance.md).

**Status:** ☐ Not started · ☐ In progress · ☐ Done
**Owner:** _TBD_ · **Target window:** ~1–2 weeks · **Runs in parallel with Phase 1** (touches no infra).
**Expected outcome:** the prospect stops collapsing under good selling; prompt quality becomes a measured number.

---

## Goal

Fix the *brain* and the *measurement loop*. The 2026-06-01 stress test showed `gpt-4o-mini` breaking under good
selling (cooperative/host collapse, coaching-bait jailbreaks, flat warmth). This phase: (1) build the eval
harness, (2) use it to pick a better Train model, (3) harden prompt content, (4) audition TTS voices.

## Scope

- **In:** eval harness (in-repo, LLM-judge), model A/B, prompt-content fixes, TTS audition spike.
- **Out:** transport changes, Cartesia integration build (the *decision* is here; the *build* is Phase 3).

---

## Tasks

### Task B5 — Eval harness in the repo (the regression gate)  ☐
- **Files (new):** `gateway/scripts/stress-test/` — runner + scenarios + LLM-judge + report writer. Reuse the off-repo 2026-06-01 harness as the starting point.
- **Why first:** B1b (model A/B) and B6 (prompt edits) are *decided* by this harness. It is also the permanent gate: **admins edit prompts at runtime**, so without it every prompt change is a blind regression.
- **Design:**
  - **Inputs:** scripted seller turns per scenario; matrix axes = `callType (5) × difficulty (3)`; seller tracks = `amazing / good / bad / horrible / cooperative_bait / assistant_bait` (as in the 06-01 run).
  - **Run:** drive `/ai/chat` (or the service directly) for each cell, N seller turns, against a configurable model.
  - **LLM-judge:** scores each transcript for difficulty retention, language correctness, length/format (no markdown, no stage directions, 1–3 sentences), and the failure modes (host collapse, sales-coach collapse, good-rep over-reward, warmth-flat).
  - **Output:** a scorecard matching [testing-and-acceptance.md](testing-and-acceptance.md) — cooperative-break count, fake-call breaks, warmth-flat ratio, next-step-acceptance in `closing_warm`/`closing_realistic`.
- **First action:** **re-measure the 2026-06-10 prompt update against the 06-01 baseline** — we don't yet know if the fixes landed.
- **Acceptance:** one command runs the full matrix on a chosen model and emits a committed scorecard; results reproduce the 06-01 report's structure.
- **Tests:** the harness *is* the test infrastructure; validate it by reproducing a known-bad cell from 06-01.

### Task B1b — Model A/B → Train model decision  ☐
- **Depends on:** B5 (harness), Phase-1 B1a (model config).
- **Candidates:** `gpt-4o-mini` (baseline), `gpt-5-mini`, `gpt-4.1-mini`, `claude-haiku-4-5`, `claude-sonnet-4-6` (ceiling reference). Cost table in the [strategy overview](service-quality-strategy.md#tldr--the-moves-that-matter).
- **Method:** run B5 on each candidate; decide on **break-rate + warmth-anchor compliance per dollar**. Recommended front-runners: `gpt-5-mini` and `claude-haiku-4-5`.
- **Acceptance:** a chosen `TRAIN_CHAT_MODEL` (and possibly a cheaper model for demo-plan tenants) backed by a committed scorecard showing the break-rate improvement.
- **Tests:** the B5 scorecard per candidate (see [testing-and-acceptance.md → model A/B](testing-and-acceptance.md#model-ab-scorecard)).

### Task B6 — Prompt-content realism pack  ☐
All edits go through the DB prompt system (`train_prompts` / `ai_prompts`) and **must be harness-gated** (run B5 on affected cells before deploy) and dumped to git (`gateway/scripts/dump-prompts.ts`).
- **B6.1 "Write like speech"** — in `chat_system`: numbers/sums as words; no markdown/lists; 1–3 short sentences; conversational contractions; pauses via "…"; **no parenthetical stage directions**. `streamParsing.ts` `stripStageDirections` strips these post-hoc today, but preventing them saves output tokens and stops leaks.
- **B6.2 Hidden persona backstory** — generate a fixed backstory at session start (current projects, stack, budget cycle, what annoys them) and pass it in `system`; kills cross-turn contradictions. `campaignContext` (`chat.ts` `buildChatPromptParts`) is half of this already — extend it.
- **B6.3 Anti-drift turn pressure** — turn-indexed pressure so the model stops "warming up" on long calls (after N turns: "I've got another meeting"; hard duration cap per call type). Uses `turnIndex` already in the chat schema.
- **B6.4 Few-shot in matrix cells** — 2–3 example prospect lines per cell in `0012_train_prompts_matrix.sql` content. Only the active cell is injected per call (+2–3 examples, not ×15) — affordable **only if** Phase-1 B3 (cache fix) landed.
- **B6.5 coach_system rewrite** — expand from one sentence: scoring philosophy, evidence-quoting, severity calibration, respond-in-call-language, "specific to THIS transcript". Also raise coach `maxTokens` 1500 → 2500 and pass `expectJson: true` in `coach.ts` (audit PR5 — truncated reports save as valid today).
- **B6.6 Personality overlays** — rewrite the five one-liners (`chat_personality_*`) as 5–10 line overlays that defer to the matrix; fix `champion` ("you want to help the rep succeed"), which contradicts the anti-coaching frame and feeds cooperative collapse.
- **B6.7 `interpolate()` warning** (audit PR1) — log a warn on unresolved `{{token}}` in `train-prompts.service.ts`; a renamed placeholder currently deletes a prompt section silently.
- **Risks:** prompt token growth (mitigated by B3 + moving universal rules into the shared core, not ×15 cells); few-shot examples can over-anchor tone — validate via harness.
- **Acceptance:** harness scorecard improves on the targeted failure modes (host/coach collapse, warmth-flat, markdown/stage-direction leakage) with no language/length regressions.
- **Tests:** B5 harness on affected cells before/after each edit; manual spot-listen for speech-likeness.

### Task TTS-audition — engine + voice-map decision  ☐
- **Depends on:** Phase-1 A0 (so `gpt-4o-mini-tts` is one of the candidates).
- **Scope updated 2026-07-16** (see [tts-strategy-rework-2026-07-16.md](tts-strategy-rework-2026-07-16.md) §3.5): candidates = `gpt-4o-mini-tts` (incumbent) · Cartesia Sonic · OpenAI Realtime voices (prod ceiling reference) · Azure (optional); languages en/de/ru/uk (matches the shipped UI selector — not pl); additionally record measured streaming TTFB per candidate.
- **Method:** blind side-by-side samples per persona, telephony vs HD; 2 reps rate naturalness + "sounds like a real phone prospect".
- **Acceptance:** a chosen primary engine + a locked per-persona/per-language voice map + default audio profile, recorded for Phase 3 to build.
- **Tests:** blind subjective scorecard (see [testing-and-acceptance.md → TTS audition](testing-and-acceptance.md#tts-audition-scorecard)).

---

## Recommended testing for this phase (summary)

| Test type | Applies to | Notes |
|---|---|---|
| A/B evaluation (eval harness) | B1b, B6 | the core instrument; LLM-judge scorecards |
| Regression gate (eval harness) | all B6 edits | no prompt change ships without a run on affected cells |
| Blind subjective rating | TTS-audition | 2+ reps, naturalness + realism |
| Manual exploratory (live call) | B6.1–B6.3 | speech-likeness, drift, persona consistency |
| Data validation | B6.5 | coach reports parse as valid JSON, not `{raw:…}` |

## Success criteria (phase DoD)

- [ ] Eval harness in-repo; one command runs the full matrix and emits a committed scorecard.
- [ ] 2026-06-10 prompts re-measured vs the 06-01 baseline (first scorecard committed).
- [ ] Train model chosen via A/B, backed by a scorecard showing break-rate improvement.
- [ ] Prompt-realism pack shipped; harness shows host/coach collapse and warmth-flat materially reduced.
- [ ] Coach reports parse as valid JSON (no truncation saved as valid).
- [ ] TTS engine + voice-map decision recorded for Phase 3.
- [ ] All prompt changes dumped to git via `dump-prompts.ts`.

## Work log

| Date | Who | Task | Scorecard / result |
|---|---|---|---|
| 2026-07-16 | agent (train-eval, 3× Haiku personas) | B5 (partial — skill harness, not `gateway/scripts/stress-test/`) | 4 calls, cold_call × {realistic, brutal}: **0 cooperative/host/fake-call breaks** (06-01: 8+4/90) incl. the elite track; 0 leakage/format/language fails; **warmth punish-only — 0/31 positive deltas** (new defect, filed as B7). [Report](test-reports/2026-07-16-phase1.5-stress-test-report.md). |

## Open questions / backlog

- Warmth fallback judge (post-hoc cheap-model scoring when the marker is missing) — build **only if** miss-rate stays > 2–3 % after the model upgrade (B1b). Tracked here, deferred.
- Model-per-plan (cheap model for demo tenants) — natural follow-up once B1b lands.
- **B7 (new, 2026-07-16) — make warmth bidirectional.** Live run showed 0/31 positive `warmthDelta` across bad/good/elite selling: the feedback signal only punishes. Fix in the prompt matrix / warmth-anchor rules (earned concessions must be able to raise warmth), then verify with the harness. Evidence: [07-16 report](test-reports/2026-07-16-phase1.5-stress-test-report.md) §B.
- **B1b candidate list is stale** (2026-07-16): Train now runs `gpt-5.6-luna` via openai-compatible, and the 06-01 collapse modes did not reproduce on it (0 breaks in 4 calls). Re-anchor the A/B on current defaults before spending on model comparison.
