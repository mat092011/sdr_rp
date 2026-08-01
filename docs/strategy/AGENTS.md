# AGENTS.md — Agent guide for the Service Quality strategy

**Audience:** any coding agent (Claude Code, OpenAI Codex, Cursor, etc.) doing implementation or testing
work that belongs to the [Service Quality Strategy](service-quality-strategy.md). Read this **before**
touching code or tests for this initiative. It is vendor-neutral; where it says "the agent," it means you.

> This complements — does not replace — the **repo-root `CLAUDE.md`** (architecture, gateway conventions,
> i18n, multi-tenancy, deployment). Root rules always win. This file adds the workflow specific to the
> strategy in `docs/strategy/`.

---

## 0. The folder

```
docs/strategy/
├── AGENTS.md                                  ← you are here
├── service-quality-strategy.md                ← overview / rationale / phase index
├── phase-0-measurability.md                   ← DONE (read + baseline)
├── phase-1-quick-wins.md
├── phase-1.5-realism-and-harness.md
├── phase-2-perceived-latency-and-resilience.md
├── phase-3-realtime-transport.md
├── testing-and-acceptance.md                  ← test suites + result tables + scorecards (fill in place)
└── test-reports/                              ← one file per run; see its README
```

Each **phase file** is the implementation spec: per-task file references, current→target state, risks,
acceptance criteria, recommended tests, a **Work log**, and **Success criteria** checkboxes.
The **testing file** is where results are recorded. **Implementation plans are built from the phase files.**

---

## 1. Before you start any work

1. **Orient via the graph, not a blind search.** Read `graphify-out/GRAPH_REPORT.md` first (root `CLAUDE.md`
   rule). For cross-module questions prefer `graphify query "…"` over grep.
2. **Read, in order:** [service-quality-strategy.md](service-quality-strategy.md) → the **specific phase file**
   for your task → the matching section of [testing-and-acceptance.md](testing-and-acceptance.md).
3. **Check phase order & dependencies.** Phases are sequenced `0 → 1 → 1.5 → 2 → 3` (1.5 runs parallel to 1).
   Do not start a task whose "Depends on" is unmet. In particular:
   - **Phase 0 baselines must be locked** before claiming any Phase 1–3 *latency* win (you need a "before").
   - **Prompt/model changes are gated by the eval harness** (Phase 1.5 B5) — see §3.
4. **Check the Work log** in the phase file — don't redo done work. Phase 0 is already shipped; verify, don't rebuild.
5. **Confirm scope.** Do exactly the task. Don't fold in adjacent refactors, new abstractions, or speculative
   error handling the task didn't ask for.

## 2. While you work — project guardrails

These are the load-bearing conventions; violating them breaks things silently.

- **Files in the repo are English-only.** (Chat may be other languages; files are English.)
- **AI calls originate from the gateway only.** Provider keys never reach the browser.
- **Per-tenant AI keys:** a "No API key for provider" error for a tenant without keys is **expected**, not a
  bug. Don't "fix" it by hardcoding platform keys.
- **Usage tracking:** every AI route `await`s `usageService.track()` after a successful response — never
  fire-and-forget. Don't change call order in the TTS route (track runs before `reply.send(stream)` to avoid
  delaying the first audio byte).
- **Streaming contract:** preserve `clientGone` handling and the SSE `event: token|done|error` shape in
  `chat.ts`. Don't block the first byte.
- **i18n:** any user-facing string ships in **en + ru + uk** (authoritative list: `NAMESPACES` in
  `frontend/src/i18n/index.ts`). Never hardcode the brand name `Neurobound` in a translation string — use the
  `{{brand}}` interpolation.
- **Prompts** live in the separate `sdr_rp_prompts` repo, not the DB and not the admin UI (those
  views are read-only). `PROMPT_KEYS` / `AI_PROMPT_KEYS` in `gateway/src/lib/prompt-keys.ts` are the
  authoritative vocabulary; `gateway/src/lib/prompt-contract.ts` declares which `{{vars}}` each
  prompt may use and is served at `GET /prompt-contract`. Prompt edits are a branch push in that
  repo, gated against the target's live contract, then a manual tag; they deploy independently of
  the app (~15 s, no build, no restart). A prompt that needs a **new** `{{var}}` requires
  `prompt-contract.ts` to be **deployed first** — the gate reads the contract from the environment
  it targets, and the deploy pre-flights `promptContractHash` before the swap.
  Since prompts and code now move separately, an app git SHA no longer pins prompt behaviour: record
  `promptsVersion` alongside it in any measurement.
- **Migrations are source of truth** for schema — `db/migrations/*.sql`, applied by `scripts/migrate.ts` in
  filename order. Deploys **do** run them now (prod on merge to `main`, staging on `deploy-staging.yml`),
  before the build, so a failing migration aborts the deploy. The runner checksums applied files: **never edit
  an applied migration**, add a new one. There is no `supabase db push` any more.
- **The Realtime speech-to-speech API stays off the production path** (Phase 3 keeps it as a comparison
  experiment only). Don't promote it.

## 3. Testing (required, not optional)

- Run the **recommended tests for the task** (listed under each task in the phase file) and record results in
  the matching row of [testing-and-acceptance.md](testing-and-acceptance.md) — fill **Result / Tester / Date /
  Notes** in place and commit the row.
- **Any prompt or model change** must run the **eval harness** — the `train-eval` skill
  (`.agents/skills/train-eval/`, adopted as the official harness 2026-07-19; the planned
  `gateway/scripts/stress-test/` port was dropped) — on the affected matrix cells **before** it
  ships, and produce a scorecard. No harness run → don't merge the change.
- For a full run/evaluation/benchmark, write a report in [test-reports/](test-reports/README.md) (naming +
  required contents in that folder's README), then copy headline numbers into the result/metric tables.
- Latency claims compare against the **Phase-0 baseline table**; always record sample size **n** and date.
- Quality gates before sign-off: `npm run lint`, `npm run typecheck`, `npm run build` — all green.

## 4. When you finish a task — Definition of Done

Tick every box that applies before you call a task done:

- [ ] Code matches the task's **target state**; scope not exceeded.
- [ ] **Recommended tests run**; result rows filled in [testing-and-acceptance.md](testing-and-acceptance.md).
- [ ] Prompt/model change → **eval-harness scorecard** produced and committed (report in `test-reports/`).
- [ ] **Metrics recorded** (with n + date) in the [Metric tracking](testing-and-acceptance.md#metric-tracking)
      table; compared to baseline.
- [ ] **Work log** row added in the phase file (date · who · task · result/measurement).
- [ ] Relevant **Success criteria** checkboxes ticked in the phase file.
- [ ] `npm run lint` / `typecheck` / `build` green.
- [ ] If code changed: **`graphify update .`** run (AST-only, no API cost).
- [ ] Prompt changes (if any) pushed to a branch in **`sdr_rp_prompts`**, gate green
      (`bun run check`), tagged, and deployed to staging before prod. If a change needed a new
      `{{var}}`, the app carrying it was deployed to that environment first.
- [ ] If a prompt or contract change is part of the result, the **prompt version is recorded** in the
      report: `GET /health` → `promptsVersion`. App git SHA alone no longer identifies the prompts.
- [ ] If schema changed: migration added under `db/migrations/` with the next free number, **and** any
      matching type in `gateway/src/types/db.ts` widened (Kysely will not infer it — a stale union fails
      `typecheck`/`build`). Deploys apply it automatically.
- [ ] Phase fully done → fill the phase's row in the [Phase sign-off](testing-and-acceptance.md#phase-sign-off)
      table.

## 5. Numbering & naming (keep consistent across all files)

- **Phases:** `0`, `1`, `1.5`, `2`, `3`. Filenames `phase-<n>-<slug>.md`.
- **Task IDs:** workstream letter + number, stable across docs — `A0`, `C4`, `C2`, `B3`, `B1a`, `B2a`, `D1`
  (Phase 1); `B5`, `B1b`, `B6.1…B6.7`, `TTS-audition` (Phase 1.5); `C1`, `D2`, `E2` (Phase 2);
  `A1`, `A2`, `A3`, `F1`, `F2`, `F3`, `B4` (Phase 3). **Reuse the existing ID — don't renumber.** New task →
  next free number in that workstream letter.
- **Test IDs:** `P<phase>-<task><seq>` → `P1-A0a`, `P15-B1b`, `P3-F2`. Add new rows in
  [testing-and-acceptance.md](testing-and-acceptance.md) under the right phase.
- **Reports:** `test-reports/YYYY-MM-DD-<phase>-<type>-report.md` (see the folder README).
- **Workstream letters:** A=TTS/voice · B=brain/prompts · C=latency · D=audio · E=governance/resilience ·
  F=real-time transport.

## 6. Commits / PRs

- Branch off `main`; don't commit to `main` directly. Commit/push only when the user asks.
- Keep doc-only changes (Work log, result tables, reports) reviewable on their own; don't bury them in a code diff.
- A code commit message ends with the project's `Co-Authored-By` line; a PR body ends with the project's
  generation footer (see root `CLAUDE.md` / harness defaults).

## 7. File map (quick links)

- Strategy overview: [service-quality-strategy.md](service-quality-strategy.md)
- Phases: [0](phase-0-measurability.md) · [1](phase-1-quick-wins.md) ·
  [1.5](phase-1.5-realism-and-harness.md) · [2](phase-2-perceived-latency-and-resilience.md) ·
  [3](phase-3-realtime-transport.md)
- Testing & sign-off: [testing-and-acceptance.md](testing-and-acceptance.md)
- Reports: [test-reports/](test-reports/README.md)
- External: [../tts-research-and-plan.md](../tts-research-and-plan.md) ·
  [../phase0-latency-metrics-plan.md](../phase0-latency-metrics-plan.md) ·
  [../../AUDIT_REPORT.md](../../AUDIT_REPORT.md) ·
  [../../live_behavior_stress_test_report.md](../../live_behavior_stress_test_report.md)
- Project root: `CLAUDE.md` (architecture & conventions — always applies)
