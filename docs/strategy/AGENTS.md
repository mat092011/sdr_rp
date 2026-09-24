# AGENTS.md — Agent guide for the Service Quality strategy

**Audience:** any coding agent (Claude Code, Codex, Cursor, …) doing implementation or testing work that
belongs to the [Service Quality Strategy](README.md). Read this **before** touching code or tests for
this initiative — Train latency, TTS, audio, resilience, prompts, or transport. It is vendor-neutral;
where it says "the agent," it means you.

> This complements — does not replace — the **repo-root `CLAUDE.md`** (architecture, gateway
> conventions, i18n, multi-tenancy, deployment). **Root rules always win.** This file adds only the
> workflow specific to `docs/strategy/`.

---

## 0. The folder

```
docs/strategy/
├── README.md                   ← current state, the map, the delivery log
├── AGENTS.md                   ← you are here
├── roadmap.md                  ← decisions already made + every open item, with evidence and sequence
├── measurements.md             ← every recorded number, with n and date
├── operations.md               ← live/operator procedures
├── testing-and-acceptance.md   ← test register + phase sign-off (fill rows in place)
└── test-reports/               ← one file per run; see its README
```

Six documents. **If you find yourself creating a seventh, you are probably duplicating one of them.**
A handoff doc, a phase file, a per-feature plan — those all belong inside `roadmap.md` (what to do),
`measurements.md` (what is true), or a `test-reports/` entry (what a run found).

---

## 1. Before you start any work

1. **Orient via the graph, not a blind search.** `graphify query "…"` for cross-module questions;
   `graphify-out/GRAPH_REPORT.md` for broad architecture (root `CLAUDE.md` rule).
2. **Read, in order:** [README.md](README.md) → the item's entry in [roadmap.md](roadmap.md) → the
   figures it cites in [measurements.md](measurements.md) → its row in
   [testing-and-acceptance.md](testing-and-acceptance.md).
3. **Check dependencies.** Roadmap items state what they depend on, and the wave order exists for a
   reason — several items are *shaped by* the outcome of an earlier one. Do not start an item whose
   gating measurement is unanswered.
4. **Never claim a latency win without a "before."** The before is a figure in
   [measurements.md](measurements.md), with its `n` and date. If there isn't one, measure first.
5. **Check the delivery log** in [README.md](README.md#2-what-shipped-and-when) — don't redo shipped
   work. Verify, don't rebuild.
6. **Confirm scope.** Do exactly the item. Don't fold in adjacent refactors, new abstractions, or
   speculative error handling it didn't ask for.

## 2. While you work — project guardrails

These are load-bearing; violating them breaks things silently.

- **Files in this repo are English-only.** Chat may be any language; source, comments, docs and commit
  messages may not. (Locale JSON values are the obvious exception.)
- **AI calls originate in the gateway only.** Provider keys never reach the browser.
- **Per-tenant AI keys:** a "No API key for provider" error for a tenant without keys is **expected**,
  not a bug. Don't "fix" it by hardcoding platform keys.
- **Usage tracking:** every AI route `await`s `usageService.track()` after a successful response — never
  fire-and-forget. Don't change call order in the TTS route (`track` runs before `reply.send(stream)` so
  it can't delay the first audio byte).
- **Streaming contract:** preserve `clientGone` handling and the SSE `event: token|done|error` shape in
  `chat.ts`. Don't block the first byte.
- **i18n:** any user-facing string ships in **en + ru + uk** (authoritative list: `NAMESPACES` in
  `frontend/src/i18n/index.ts`). Never hardcode the brand name in a translation string — use the
  `{{brand}}` interpolation.
- **Prompts** live in the separate **`sdr_rp_prompts`** repo — not the database, not the admin UI (those
  views are read-only). `PROMPT_KEYS` / `AI_PROMPT_KEYS` in `gateway/src/lib/prompt-keys.ts` are the
  authoritative vocabulary; `gateway/src/lib/prompt-contract.ts` declares which `{{vars}}` each prompt
  may use and is served at `GET /prompt-contract`. Prompt edits are a branch push in that repo, gated
  against the target's **live** contract, then a manual tag; they deploy independently of the app
  (~15 s, no build, no restart). A prompt needing a **new** `{{var}}` requires the app carrying it to
  be **deployed first** — the gate reads the contract from the environment it targets, and the deploy
  pre-flights `promptContractHash` before the swap. **Prompts and code deploy separately, so an app git
  SHA no longer pins prompt behaviour: record `promptsVersion` alongside it in any measurement.**
- **Migrations are the source of truth** for schema (`db/migrations/*.sql`, applied in filename order by
  `scripts/migrate.ts`). Deploys run them before the build, so a failing migration aborts the deploy.
  The runner checksums applied files: **never edit an applied migration**, add a new one.
- **The engine is pinned per call and resolved server-side.** The client sends a `callSessionId`, never
  an engine. Don't add an engine field to a request schema; a forged one is stripped by design.
- **Realtime is the voice assistant's transport and nothing else.** Train is one lane — STT → LLM →
  TTS — with no flag and no fallback path to protect. The speech-to-speech lane was removed from it
  on 2026-09-22 because it cannot host a per-tenant text provider, which is the product's
  differentiator; don't reintroduce a second transport there. The browser-direct ephemeral-key
  connection the assistant uses is the **one** carve-out from "AI calls originate in the gateway",
  and it is not widened — that is why the STT uplink proxies Deepgram rather than connecting direct.

## 3. Testing (required, not optional)

- Run the validation listed under the item in [roadmap.md](roadmap.md) and record the result in the
  matching row of [testing-and-acceptance.md](testing-and-acceptance.md) — fill **Result / Tester / Date
  / Notes** in place and commit the row.
- **Any prompt or model change must run the eval harness** — the `train-eval` skill
  (`.agents/skills/train-eval/`, the official harness since 2026-07-19) — on the affected matrix cells
  **before** it ships, and produce a scorecard. No harness run → don't merge the change.
- For a full run, evaluation or benchmark, write a report in [test-reports/](test-reports/README.md)
  (naming + required contents in that folder's README), then copy the headline numbers into
  [measurements.md](measurements.md).
- **Always record sample size `n` and date.** A figure without them does not go into
  [measurements.md](measurements.md).
- A test that needs a text provider but not a *real* one can run on `AI_TEXT_PROVIDER=mock` (refused
  when `NODE_ENV=production`). **Never for latency work** — it removes the term being measured. Details
  in [testing-and-acceptance.md](testing-and-acceptance.md#test-environment).
- Quality gates before sign-off: `bun run lint`, `bun run typecheck`, `bun run build` — all green.

## 4. When you finish a task — Definition of Done

Tick every box that applies:

- [ ] Code matches the item's target state; scope not exceeded.
- [ ] Validation run; result rows filled in [testing-and-acceptance.md](testing-and-acceptance.md).
- [ ] Prompt/model change → **eval-harness scorecard** produced and committed as a `test-reports/` entry.
- [ ] Numbers recorded (with **n + date**) in [measurements.md](measurements.md), including the
      [master metric table](measurements.md#10-master-metric-tracking) if a tracked metric moved.
- [ ] A row added to the delivery log in [README.md](README.md#2-what-shipped-and-when).
- [ ] `lint` / `typecheck` / `build` green.
- [ ] If code changed: **`graphify update .`** run (AST-only, no API cost).
- [ ] Prompt changes pushed to a branch in **`sdr_rp_prompts`**, gate green (`bun run check`), tagged,
      deployed to staging before prod; if a new `{{var}}` was needed, the app carrying it was deployed
      to that environment first.
- [ ] If a prompt or contract change is part of the result, `promptsVersion` from `GET /health` recorded
      in the report.
- [ ] If schema changed: migration added under `db/migrations/` with the next free number, **and** the
      matching type in `gateway/src/types/db.ts` widened by hand (Kysely will not infer it — a stale
      union fails `typecheck`).
- [ ] User-facing strings ship in **en + ru + uk**.

## 5. Numbering & naming

- **Task IDs:** workstream letter + number, stable across every document, commit and report.
  **Reuse the existing ID — never renumber.** A new task takes the next free number in its letter.
  - **Workstream letters:** `A` = TTS/voice · `B` = brain/prompts/harness · `C` = latency ·
    `D` = audio · `E` = governance/resilience · `F` = real-time transport.
  - In use: `A0`–`A9` · `B1a`–`B12` (incl. `B5c`, `B6.1`–`B6.7`, `B6.1a`–`B6.1c`, `B12a`–`B12d`) · `C1`–`C7` (incl. `C1a`–`C1e`, `C6a`–`C6c`) ·
    `D1`–`D3` · `E1`–`E15` · `F1`–`F7` · `TTS-audition`.
  - **An ID listed here must be defined in [roadmap.md](roadmap.md).** `B6.1`–`B6.7` sat in this list
    for weeks with no definition anywhere, so the numbers were reserved but their meaning was not —
    which is how a shipped item (`B6.7`) went on looking like open work. If you reserve a number here,
    write its row there in the same change.
- **Test IDs:** `P<phase>-<task><seq>` → `P1-A0a`, `P15-B5b`, `P2-C1c`, `P3-E8`. The phase numbers
  (`0`, `1`, `1.5`, `2`, `3`) survive **only** as groupings in
  [testing-and-acceptance.md](testing-and-acceptance.md), because they are baked into committed reports
  and commit messages. They are not a plan — the plan is the wave order in [roadmap.md](roadmap.md).
- **Measurement IDs:** `M<n>` for open measurements, listed in
  [roadmap.md](roadmap.md#open-measurements).
- **Risk IDs:** `R<n>` for risk-register rows, listed in [roadmap.md](roadmap.md#risk-register).
  A closed risk **keeps its number and is struck through in place** rather than removed — `R1` and
  `R8` are closed and still occupy theirs, for the same reason task IDs are never renumbered.
- **Reports:** `test-reports/YYYY-MM-DD-<phase>-<type>-report.md` (see the folder README).

## 6. Commits / PRs

- Branch off `main`; don't commit to `main` directly. Commit and push only when the user asks.
- Keep doc-only changes (measurements, result rows, reports) reviewable on their own; don't bury them in
  a code diff.
- A code commit message ends with the project's `Co-Authored-By` line; a PR body ends with the project's
  generation footer (see root `CLAUDE.md`).

## 7. Quick links

- Strategy: [README.md](README.md) · [roadmap.md](roadmap.md) · [measurements.md](measurements.md) ·
  [operations.md](operations.md) · [testing-and-acceptance.md](testing-and-acceptance.md) ·
  [test-reports/](test-reports/README.md)
- Harness: `.agents/skills/train-eval/SKILL.md` (probes: `tts-matrix.js`, `pipeline-probe.js`,
  `stt-sweep.js`, `tts-probe.js`, `run-call.js`, `generate-assets.mjs`)
- Repo root: `CLAUDE.md` (architecture & conventions — always applies) ·
  [`AUDIT_REPORT.md`](../../AUDIT_REPORT.md) (security/perf audit, referenced as `S*`/`P*`/`PR*`)
