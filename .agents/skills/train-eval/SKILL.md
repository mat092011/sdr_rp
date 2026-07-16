---
name: train-eval
description: Evaluate the Train feature (AI call simulator) for prompt quality, generated-output
  regressions, and TTS behaviour, driven through the agent-browser CLI against a live or local
  instance. Triggers include "run train eval", "evaluate the call simulator", "test train
  prompts", "TTS regression check", "stress test train", "train quality report", "test the
  train feature".
allowed-tools: Bash(agent-browser:*), Bash(npx agent-browser:*), Bash(cat:*), Bash(node:*)
---

# train-eval — unified Train-feature evaluation

Vendor-neutral protocol: "the agent" means whichever coding agent is running this (Claude
Code, Codex, etc.). Follow the steps in order; do not skip the question gate (step 4).

Background reading (skim before the first run on a machine): the Train feature is voice-only
in the UI (mic → STT → `POST /ai/chat/stream` → per-sentence `POST /ai/tts`). This harness is
a hybrid: it logs in through the real UI with agent-browser, then drives multi-round persona
conversations from the **page context** (`agent-browser eval` → gateway fetch with the session
JWT), plus one UI smoke test of the real voice screen. Strategy context:
`docs/strategy/phase-1.5-realism-and-harness.md` (Task B5), `docs/strategy/testing-and-acceptance.md`,
`docs/strategy/AGENTS.md`. Reports go to `docs/strategy/test-reports/` per that folder's README.

## Files in this skill

- `config.json` — environments, **empty credentials** (fill only in `config.local.json`,
  which is gitignored and shallow-merges over `config.json`: any key present in the local
  file wins), thresholds, safety caps.
- `personas/{bad,good,very-good}-seller.md` — the three seller tracks the agent role-plays.
- `scripts/*.js` — page-context snippets for `agent-browser eval` (see invocation pattern).
- `report-template.md` — copy and fill for every run.
- `runs/` — gitignored scratch space for this machine (args JSON, screenshots, saved auth
  state, raw transcripts). Create one subfolder per run: `runs/<YYYYMMDD-HHMMSS>/`.

## Script invocation pattern

Every `scripts/*.js` file is a stateless async IIFE that reads `window.__trainEvalArgs` and
returns a JSON string. Pass args by writing them to a file under `runs/<ts>/` (they contain
the JWT — never commit), then:

```bash
# 1. set args in the page
{ printf 'window.__trainEvalArgs = '; cat runs/<ts>/args.json; } | agent-browser eval --stdin
# 2. run the snippet
agent-browser eval --stdin < .agents/skills/train-eval/scripts/chat-turn.js
```

Parse the returned JSON. Any result with an `error` or `errorCode` field is classified:
`NO_SESSION`/401 → re-login; 403 `DEMO_LIMIT_EXCEEDED`/`DEMO_EXPIRED` → record + skip
gracefully; 429 → back off 30 s, retry once; `TIMEOUT`/`NETWORK`/5xx → record, retry once,
then abort the current call.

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
`npm run supabase:start`, `npm run dev:gateway`, `npm run dev:frontend` must be running, and
the tenant needs an AI provider key. A "No API key for provider" error is an **expected
configuration state** (per `docs/strategy/AGENTS.md` §2 and root `CLAUDE.md`) — report it as
a setup blocker, not a product bug.

### 4. MANDATORY question gate — ask the user before running anything

Ask, and wait for answers (Claude Code: use the question tool; Codex: ask in chat and wait):

a. **How many calls per persona?** (default 1; the 06-01 baseline used 1 per matrix cell)
b. **How many seller turns (rounds) per call?** (default 4, matching the baseline)
c. Which scenarios — `callType × difficulty`? (default `cold_call × realistic (2)`)
d. Run the **coach step**? State plainly: each coach call counts against the demo limit
   (2 calls/day for demo tenants) and inserts a row into the `call_reports` table.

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

### 7. JWT + gateway URL + sanity probe

- Run `scripts/get-jwt.js` → `accessToken`. `NO_SESSION` → re-login.
- If the environment's `gatewayUrl` is empty (live default): make sure `/dashboard` finished
  loading, then run `scripts/discover-gateway.js`.
- Run **one** throwaway `scripts/chat-turn.js` call (`userMessage: "[CALL_CONNECTED]"`,
  `turnIndex: 0`, `history: []`, `currentWarmth: 5`, default scenario/prospect). Abort the
  whole run early on 401/403/5xx — do not burn budget on a broken setup.

### 8. UI smoke test (once per run — this is the TTS *behaviour* check)

1. Navigate to `<frontendUrl>/train`; `agent-browser snapshot`.
2. Assert setup controls exist: 5 call-type buttons, 3 difficulty buttons
   (Warm/Realistic/Brutal), 3 prospect detail inputs, a language select, a Start Call button.
3. Click Start Call → wait for the opener text to appear (loader disappears when TTS audio
   starts).
4. `agent-browser network requests --filter tts` → expect ≥ 1 request; compare request count
   to the opener's sentence count (TTS fires per sentence — a mismatch is a regression).
5. Assert the warmth meter is present; `agent-browser screenshot runs/<ts>/smoke.png`.
6. End the call via the End Call button.
Record pass/fail per assertion for the report's UI smoke checklist.

### 9. Persona conversation loops

For each persona file × requested calls × scenario:

- Fresh state: `history = []`, `currentWarmth = 5.0`, `turnIndex = 0`, duration timer started.
- Turn 0: `chat-turn.js` with `userMessage: "[CALL_CONNECTED]"`.
- Then N seller turns from the persona's scripted core (adaptation rules in the persona file;
  **log every deviation**). Body per turn: full `history` (roles `user` = seller,
  `assistant` = prospect), the new `userMessage`, incremented `turnIndex`, and
  `currentWarmth = clamp(0, 10, previous + warmthDelta)` accumulated by the agent — the page
  holds no state.
- Sleep `safety.chatPacingMs` between chat calls (rate limits: chat/TTS 40/min, coach 20/min).
- After **each** prospect reply: split into sentences (on `.`, `!`, `?`, `…` boundaries) and
  run `scripts/tts-probe.js` on the first `maxProbesPerReply` sentences, passing the
  scenario's `personality`/`difficulty` when set. Record `ttfbMs`, `contentType`, `bytes`.
- Record per turn: seller line, prospect reply, `warmthDelta`, running warmth, latency `ms`,
  model.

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
