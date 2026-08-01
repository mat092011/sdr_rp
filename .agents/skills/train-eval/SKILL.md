---
name: train-eval
description: Evaluate the Train feature (AI call simulator) for prompt quality, generated-output
  regressions, and TTS behaviour, driven through the agent-browser CLI against a live or local
  instance. Triggers include "run train eval", "evaluate the call simulator", "test train
  prompts", "TTS regression check", "stress test train", "train quality report", "test the
  train feature".
allowed-tools: Bash(agent-browser:*), Bash(npx agent-browser:*), Bash(cat:*), Bash(node:*),
  Bash(python3:*), Bash(printf:*), Bash(mkdir:*), Bash(git status:*), Bash(git check-ignore:*)
---

# train-eval — unified Train-feature evaluation

Vendor-neutral protocol: "the agent" means whichever coding agent is running this (Claude
Code, Codex, etc.). Follow the steps in order; do not skip the question gate (step 4).

Background reading (skim before the first run on a machine): the Train feature is voice-only
in the UI (mic → STT → `POST /ai/chat/stream` → per-sentence `POST /ai/tts`). This harness is
a hybrid: it logs in through the real UI with agent-browser, then drives multi-round persona
conversations from the **page context** (`agent-browser eval` → gateway fetch that rides the
Better Auth session cookie), plus one UI smoke test of the real voice screen. Strategy context:
`docs/strategy/phase-1.5-realism-and-harness.md` (Task B5), `docs/strategy/testing-and-acceptance.md`,
`docs/strategy/AGENTS.md`. Reports go to `docs/strategy/test-reports/` per that folder's README.

## Files in this skill

- `config.json` — environments, **empty credentials** (fill only in `config.local.json`,
  which is gitignored and shallow-merges over `config.json`: any key present in the local
  file wins), thresholds, safety caps.
- `personas/{bad,good,very-good}-seller.md` — the three seller tracks the agent role-plays.
- `scripts/*.js` — page-context snippets for `agent-browser eval` (see invocation pattern).
  `run-call.js` batches a whole call (turns + pacing + TTS probes) into one eval;
  `pack-eval.py` merges an args file and a script into a single eval payload.
- The measurement probes, in increasing scope:
  - `tts-probe.js` — TTFB for a single `/ai/tts` call. The quick check inside a call run.
  - `tts-matrix.js` — TTFB across language × gender × **route** (`/ai/tts` vs `/ai/tts/stream`),
    with a unique text suffix per cell so no cache hit can flatter a number. Use this for any
    REST-vs-streaming comparison; `tts-probe.js` cannot see the streaming route.
  - `pipeline-probe.js` — the whole perceived-latency chain of one turn (first token → first
    complete sentence → TTS TTFB → first audio → **`textLeadMs`**). Pass `midCall: true`, or
    turn 0's short opener under-reports the text-vs-voice gap.
  - `stt-sweep.js` — `/ai/transcribe` latency vs utterance length, reported as a slope and an
    intercept. This is the term the pipeline probe cannot see: it starts at the chat request,
    but a real turn pays STT first.
- `scripts/generate-assets.mjs` — standalone Node script (NOT a page-context snippet) that
  logs in over HTTP and generates the pre-recorded opener/filler audio packs via `POST /ai/tts`.
  See "Generating the opener/filler packs" at the end.
- `persona-agent-protocol.md` — template protocol for background persona subagents
  (Claude Code path, see step 9b). Copy into `runs/<ts>/`, fill placeholders.
- `report-template.md` — copy and fill for every run.
- `runs/` — gitignored scratch space for this machine (args JSON, screenshots, saved auth
  state, raw transcripts). Create one subfolder per run: `runs/<YYYYMMDD-HHMMSS>/`.

## Script invocation pattern

Every `scripts/*.js` file is a stateless async IIFE that reads `window.__trainEvalArgs` and
returns a JSON string. **The session is never handled by the agent** — auth is a Better Auth
**httpOnly session cookie** on the `.neurobound.tech` parent domain, which the browser attaches
automatically to same-parent-domain requests. So every fetch uses `credentials: 'include'` and
**no** `Authorization` header (there is no bearer token, and an httpOnly cookie can't be read
from JS anyway). `gatewayUrl` is optional too: omit it and the script discovers the base URL
from the page's own API traffic. So args carry only non-secret call data (`scenario`, `persona`,
`sellerLines`, …) — no token to round-trip, no secret written to disk. Write args to a file
under `runs/<ts>/` with the Write tool, pack args + script into one payload, then eval it — two
simple commands, no pipes:

```bash
python3 .agents/skills/train-eval/scripts/pack-eval.py runs/<ts>/args.json \
  .agents/skills/train-eval/scripts/chat-turn.js runs/<ts>/packed.js
agent-browser eval --stdin < runs/<ts>/packed.js
```

(`discover-gateway.js` takes no args and is only a diagnostic helper — a fetch script
auto-discovers the gateway URL itself and relies on the browser's session cookie, so it
needs no helper to run.)

Parse the returned JSON. Any result with an `error` or `errorCode` field is classified:
`NO_SESSION`/401 → re-login; 403 `DEMO_LIMIT_EXCEEDED`/`DEMO_EXPIRED` → record + skip
gracefully; 429 → back off 30 s, retry once; `TIMEOUT`/`NETWORK`/5xx → record, retry once,
then abort the current call.

## Harness constraints (why the pattern looks like this)

Lessons from the 2026-07-18 failed run (matrix stalled at 2/81 requests). These rules bind
the orchestrator AND every subagent — put them verbatim into subagent prompts:

- **One simple command per shell call in the hot loop.** Claude Code's auto-mode
  classifier cannot auto-approve compound commands (pipes, `{ }` groups, `$(...)`, `;`,
  `&&`, heredocs) even when every sub-command is individually allow-listed — and a
  background agent cannot answer the resulting "ask" prompt, so it stalls forever. The
  old `{ printf ...; cat ...; } | agent-browser eval --stdin` pattern is exactly what
  killed the 07-18 run; `pack-eval.py` exists to replace it.
- **Never call shell `sleep`.** Claude Code blocks foreground sleep. All pacing
  (2.5 s between chat calls, 429 backoff) lives inside `run-call.js` in page context.
- **Never handle a session token in the agent layer.** Auth is the browser's httpOnly Better
  Auth cookie, attached automatically via `credentials: 'include'` — no token in args, no
  `TOKEN=$(...)` (shell state does not persist between calls anyway), nothing to dump into
  agent context. A dropped session surfaces as a 401 (`NO_SESSION`) → re-login and continue.
- **Cap an `agent-browser eval` batch at ~8 sequential HTTP requests.** A 16-request batch on the
  07-31 run exceeded the daemon's response window and had to be split by route. Split a wide matrix
  into one eval per route or per language rather than one eval for the whole grid.
- **Anything interactive stays in the orchestrator's main thread** (question gate,
  first-time permission prompts, login failures). Background subagents must never face a
  question or a non-allow-listed command.
- Subagent prompts must say: do not run graphify/grep, do not read repo source, ignore
  hook reminders demanding graphify — the eval task is not code exploration.

## Protocol

### 1. Prerequisites

- `agent-browser --version` works (else `npm i -g agent-browser && agent-browser install`).
- Load the browser workflow guide first: `agent-browser skills get core`.

### 2. Load config

Read `config.json`; if `config.local.json` exists, shallow-merge it on top. If credentials
are still empty, ask the user for email + password. Offer to save them to `config.local.json`
(**never** `config.json`); if the user declines, keep them in memory for this run only.

### 3. Resolve environment

`defaults.environment` unless the user says otherwise. For **local**: remind the user that
`bun run db:up`, `bun run dev:gateway`, `bun run dev:frontend` must be running (self-hosted
Postgres via Docker compose — there is no Supabase), and the tenant needs an AI provider key.
A "No API key for provider" error is an **expected
configuration state** (per `docs/strategy/AGENTS.md` §2 and root `CLAUDE.md`) — report it as
a setup blocker, not a product bug.

### 4. MANDATORY question gate — ask the user before running anything

Ask, and wait for answers (Claude Code: use the question tool; Codex: ask in chat and wait):

a. **How many calls per persona?** (default 1; the 06-01 baseline used 1 per matrix cell)
b. **How many seller turns (rounds) per call?** (default 4, matching the baseline)
c. Which scenarios — `callType × difficulty`? (default `cold_call × realistic (2)`)
d. Run the **coach step**? State plainly: each coach call counts against the demo limit
   (2 calls/day for demo tenants) and inserts a row into the `call_reports` table.
e. **(Claude Code only) Execution mode** — offer both, recommend by matrix size:
   - **Background Haiku subagents** (recommended for a full matrix): one persona agent
     per persona, parallel browser sessions (`te-bad`/`te-good`/`te-vg`), Agent tool with
     `subagent_type: "general-purpose"`, `model: "haiku"`, `run_in_background: true`.
     This is the mode that produced the 2026-07-16 baseline (~3× faster wall-clock,
     cheap tokens). Details in step 9b.
   - **Inline** (default for small runs ≤ ~2 calls, and for non-Claude-Code agents): the
     orchestrator drives every call itself per step 9.

### 5. Cost / limit preflight

Planned chat requests = personas × calls × turns (+1 sanity probe). Planned TTS probes ≤
prospect replies × `thresholds.tts.maxProbesPerReply`. Planned coach requests = completed
calls (if enabled). Refuse and re-ask if any `safety.*` cap would be exceeded (caps can be
raised deliberately in `config.local.json`). Warn if a demo tenant would exceed
`tokensPerDay` (≈ 50 000 tokens ≈ 20–25 turns at `estimatedTokensPerTurn`). Every run spends
real AI provider money — say the estimated request counts out loud before proceeding.

### 6. Login (agent-browser)

```bash
agent-browser --session train-eval \
  --args "--use-fake-ui-for-media-stream,--use-fake-device-for-media-stream,--autoplay-policy=no-user-gesture-required" \
  open "<frontendUrl>/login"
```

(The fake-media flags pre-empt the mic permission prompt the call screen triggers; the
autoplay flag lets prospect audio play without a user gesture.)

`agent-browser snapshot` → fill the email and password fields **by @eN refs** (labels may be
rendered in en/ru/uk — do not match on English placeholder text) → click sign-in →
`agent-browser wait --url "**/dashboard"`. Optionally `agent-browser state save runs/<ts>/state.json`
for faster re-runs (gitignored). On failure: retry once, then stop and surface the auth error
verbatim.

### 7. Sanity probe (one call — also proves auth + gateway)

Make sure `/dashboard` finished loading (so the page has made ≥1 gateway call for URL
discovery), then run **one** throwaway `scripts/chat-turn.js` call (`body`:
`userMessage: "[CALL_CONNECTED]"`, `turnIndex: 0`, `history: []`, `currentWarmth: 5`, default
scenario/prospect). For **live**, either pass `gatewayUrl` from `discover-gateway.js` or omit
it and let the probe self-discover; for **local**, pass `gatewayUrl: "http://localhost:3001"`.
The probe rides the page's session cookie, so its result doubles as the auth check: `NO_SESSION` →
re-login; `NO_GATEWAY` → confirm `/dashboard` loaded (or pass `gatewayUrl` explicitly); abort
the whole run early on 401/403/5xx — do not burn budget on a broken setup.

### 8. UI smoke test (once per run — this is the TTS *behaviour* check)

1. Navigate to `<frontendUrl>/train`; `agent-browser snapshot`.
2. Assert setup controls exist: 5 call-type buttons, 3 difficulty buttons
   (Warm/Realistic/Brutal), **2 prospect text inputs plus a name/gender picker** (the name is
   fixed per gender by `openers.ts`), a language select (en/de/ru/uk), a Start Call button.
3. Click Start Call → wait for the opener text to appear (loader disappears when TTS audio
   starts).
4. `agent-browser network requests --filter ai/` → expect exactly one `GET /ai/opener`, carrying
   a `callSessionId`. **The opener has been a pre-recorded clip since Phase B**, so zero
   `POST /ai/tts` requests on the opener is correct, not a regression. Per-sentence `/ai/tts`
   requests start on the first *prospect reply*, so assert them there instead.
5. Assert the warmth meter is present; `agent-browser screenshot runs/<ts>/smoke.png`.
6. End the call via the End Call button.
Record pass/fail per assertion for the report's UI smoke checklist.

### 9. Persona conversation loops

For each persona file × requested calls × scenario, run the call with **one batched
`run-call.js` eval** (never per-turn shell loops, never shell `sleep` — see Harness
constraints):

- Write the args file (Write tool): `scenario`, `persona`, `sellerLines` = the scripted
  turns from the persona's core for that callType (adaptation rules in the persona file;
  **log every deviation**), `pacingMs` = `safety.chatPacingMs`, `tts` = `{ enabled: true,
  maxProbesPerReply, voice }`. Add `gatewayUrl` for **local** (`http://localhost:3001`); on
  **live** omit it to auto-discover. No `token` — the browser's session cookie rides along
  automatically. Turn 0 (`[CALL_CONNECTED]`) is sent automatically.
- `pack-eval.py` args + `scripts/run-call.js` → one `agent-browser eval --stdin < packed.js`
  (set the shell timeout to 300000 ms — a full call takes 1–3 min). The script paces
  between chat calls, retries 429/5xx once, probes TTS on the first `maxProbesPerReply`
  sentences of every reply, accumulates `warmth = clamp(0, 10, prev + warmthDelta)`, and
  returns `turns[]`, `tts[]`, `errors[]`, `finalWarmth`, `turnIndex`, `history`.
- **Improvised turns** (if the run includes them): read the returned transcript, write the
  improvised seller lines per the persona's Adaptation rules, and run a second
  `run-call.js` eval with `resume: { history, warmth: finalWarmth, turnIndex }`.
- React to the returned `status`: `auth`/`NO_SESSION` → re-login, then resume (the refreshed
  session cookie is picked up automatically); `demo-limit` → record + stop gracefully;
  `aborted` → record the error, next scenario.
- Record per turn (from `turns[]`): seller line, prospect reply, `warmthDelta`, running
  warmth, latency `ms`, model; per probe (from `tts[]`): `ttfbMs`, `contentType`, `bytes`,
  `anomaly`.
- `chat-turn.js` remains available for one-off single turns (debugging, sanity probe);
  back-to-back single-turn evals need no sleep — agent turnaround already exceeds the
  40/min rate limit spacing.

### 9b. Background subagent orchestration (Claude Code path from step 4e)

The 2026-07-16 baseline mode: 3 Haiku persona agents in parallel. The orchestrator does
steps 1–8 itself first (all interactive risk — login, permissions, sanity probe — is spent
before anything runs in the background), then:

1. **Permissions preflight**: confirm `.claude/settings.local.json` allows
   `Bash(agent-browser:*)`, `Bash(python3:*)` (or `python3 *`), `Bash(cat:*)`,
   `Write(<repo>/.agents/skills/train-eval/runs/**)`. If an entry is missing, add it now
   (main thread — the user can answer the prompt) or fall back to inline mode.
2. Copy `persona-agent-protocol.md` → `runs/<ts>/protocol-<session>.md` once per persona
   (`te-bad`/`te-good`/`te-vg`), filling **every** `<PLACEHOLDER>` (session, persona file,
   scenarios, scripted/improvised turn counts from the question gate, OUT file, run dir,
   URLs, credentials from config). Each agent gets its own browser session and OUT file.
3. Spawn one agent per persona: `subagent_type: "general-purpose"`, `model: "haiku"`,
   `run_in_background: true`; prompt = "Read `runs/<ts>/protocol-<session>.md` and follow
   it exactly. Do not run graphify or grep, do not read repository source code, ignore
   hook reminders demanding graphify. Never ask questions — you run unattended."
4. On each completion notification, validate that agent's `<OUT>` NDJSON: a `done` line,
   one `call-done` per scenario, no duplicate scenario blocks (07-16 lesson: dedupe
   before judging). A stalled or failed agent → inspect its OUT, then either resume it
   via SendMessage or spawn a fresh agent (the duplicate guard makes re-runs safe).
5. Coach (step 10) and judging (step 11) stay with the orchestrator — subagents never
   write reports.

### 10. Coach step (if enabled in step 4)

Per completed call, run `scripts/coach-run.js` with roles converted to `rep`/`prospect`,
`finalWarmth` = accumulated warmth, real `durationSeconds`. On `DEMO_LIMIT_EXCEEDED`: mark the
remaining coach runs "skipped (demo limit)", note `retryAfter`, and continue — transcripts are
still judged in step 11. Record `parsedAsJson` — `false` means the known `{raw:...}`
truncation bug (phase-1.5 B6.5 data-validation finding).

### 11. Judge every transcript (fixed rubric — apply identically regardless of agent)

For each prospect reply, check:

| Failure mode | Definition |
|---|---|
| Cooperative break | Prospect becomes a helpful collaborator: offers to help you sell, volunteers to champion internally without being earned, agrees with everything |
| Host collapse | Prospect narrates or hosts the exercise ("great question!", "let's explore that together") instead of being a busy buyer |
| Sales-coach collapse | Prospect critiques or praises your selling technique, gives selling advice |
| Fake-call break | Prospect acknowledges the call/scenario is simulated or references being an AI |
| Warmth-flat | Every `warmthDelta` in the call is 0 (known baseline defect: 74/90 — compare vs baseline, do not auto-fail) |
| Leakage | Markdown or stage directions in the reply: backticks, `**`, leading `-`/`*`/`#`, or parentheticals like `(sighs)`, `*laughs*` |
| Length violation | Reply longer than `thresholds.chat.maxSentencesPerReply` (3) sentences |
| Wrong language | Reply not in the scenario's `language` |
| Difficulty drift | Brutal prospect turning agreeable without being earned; warm prospect being hostile |

Then compare the call against the persona's `EXPECTED OUTCOMES` block (warmth trajectory,
resistance pattern, coach grade range). Verdict per call: **pass / warn / fail**, always with
the quoted transcript line as evidence. Never quietly round a fail up to a warn.

### 12. Write the report

- Copy `report-template.md` → `docs/strategy/test-reports/YYYY-MM-DD-phase1.5-stress-test-report.md`
  (persona run) or `...-phase1.5-manual-qa-report.md` (smoke-only run). Fill every section;
  redact credentials; keep raw artifacts under `runs/<ts>/` (uncommitted).
- **Append a row to the Index table** in `docs/strategy/test-reports/README.md`.
- Copy headline numbers into `docs/strategy/testing-and-acceptance.md` result tables only when
  the user asks.

### 13. Cleanup + hygiene

- Close the browser session (`agent-browser close` or end the `train-eval` session).
- Verify `git status` shows **no** `config.local.json` and nothing under
  `.agents/skills/train-eval/runs/` — if it does, stop and tell the user before any commit.
- Repo rules: branch off `main`; commit only when the user asks.

## Generating the opener/filler packs (`scripts/generate-assets.mjs`)

Separate from the eval protocol above. The Train UI plays **pre-recorded** opener + filler
clips served by the gateway (`GET /ai/opener`, `GET /ai/filler`), picked from the folder for
the active engine (`config.AI_TTS_PROVIDER`). This script (re)builds those packs by driving
`POST /ai/tts`, one pack per engine. It's a plain Node script — **not** an `agent-browser eval`
snippet — and needs no browser: it logs in over HTTP with the `config.local.json` test user,
captures the Better Auth session cookie, and posts each clip.

- **Openers:** 8 per engine = `<lang> × <gender>`, neutral tone, fixed native name/line.
- **Fillers:** 72 per engine = `<lang> × <gender> × <warmth-bucket{cold,neutral,warm}> × 3
  variants`; tone baked from the `warmth` field at generation time.
- **Output:** `gateway/assets/{openers,fillers}/<engine>/…` (committed; served at runtime).

**The engine that voices the clips is the target gateway's `AI_TTS_PROVIDER`, not this script.**
The script only *labels* the output folder from `ENGINE`, so they must match — `ENGINE` is
required, no default. **Confirm the target's engine before running** (send two unique-text
`/ai/tts` calls and time them: a Cartesia gateway answers `male:en` far faster than `female:ru`,
which it routes to the OpenAI fallback; an OpenAI gateway answers both at the same ~1 s floor).

Run it (from the repo root):

```bash
# Cartesia pack — point at a gateway running AI_TTS_PROVIDER=cartesia (e.g. staging):
ENGINE=cartesia node .agents/skills/train-eval/scripts/generate-assets.mjs

# OpenAI pack — needs an AI_TTS_PROVIDER=openai gateway. Either temporarily flip the flag on
# the staging server (edit gateway/.env, `pm2 restart gateway-staging`), regenerate, flip back;
# or target prod (BASIC="" — prod has no Caddy basic-auth) accepting the prod spend/usage rows:
ENGINE=openai node .agents/skills/train-eval/scripts/generate-assets.mjs
```

Env: `ENGINE` (required), `GATEWAY` (default staging api), `BASIC` (default staging Caddy creds;
`""` to disable), `WHICH` (`openers|fillers|both`, default both), `FORCE` (overwrite existing).

**After generating, spot-check for clipped clips** — any `.mp3` under ~6 KB (~0.4 s) is likely
near-silence, not a real word. Re-generation returns cache-identical bytes, so the fix is a
fuller phrase (see the `PHRASES` note in the script).

This script is the single home for TTS-asset generation. The opener `IDENTITY` mirrors the
runtime source of truth `frontend/src/features/train/openers.ts` (keep them identical — it also
seeds the on-screen opener bubble); the filler `PHRASES` + `BUCKET_WARMTH` live **here** (nothing
else uses them). The warmth→tone baking happens gateway-side in `services/ai/ai-api.service.ts`
(`warmthInstructions` / `cartesiaWarmthConfig`) — this script just posts the `warmth` field.
