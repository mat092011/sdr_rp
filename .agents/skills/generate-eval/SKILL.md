---
name: generate-eval
description: Evaluate the Generate feature (cold email + sequence quality) for admission accuracy,
  copy quality, provenance violations and runtime reliability, driven through the agent-browser CLI
  against a live or local instance. Triggers include "run generate eval", "evaluate generate",
  "test the email quality", "generate quality report", "check admission accuracy", "evaluate cold
  email output".
allowed-tools: Bash(agent-browser:*), Bash(npx agent-browser:*), Bash(cat:*), Bash(node:*),
  Bash(python3:*), Bash(printf:*), Bash(mkdir:*), Bash(git status:*), Bash(git check-ignore:*)
---

# generate-eval — Generate-feature evaluation

Vendor-neutral: "the agent" means whichever coding agent is running this. Follow the steps in
order; do not skip the question gate (step 4).

Read `docs/generate-quality/CONTEXT.md` before the first run. It explains the pipeline this
harness is measuring and the invariants that must not be "fixed".

## The one rule that makes this harness worth running

**Score eligible and ineligible inputs separately. Never combine them into one number.**

A previous evaluation reported 37.5% and triggered weeks of prompt iteration. Split by input
eligibility, the same data read:

| Population | Passed |
|---|---:|
| Inputs with aligned signal + capability + proof | 9/10 |
| Inputs with weak, mismatched or absent evidence | 0/14 |

The prompts were close to fine. The product was turning unusable inputs into emails instead of
declining, and the aggregate hid both facts. An aggregate pass rate here is not a simplification —
it is the specific mistake that cost the most time on this project.

So: **Track A** measures copy quality on inputs that *should* produce an email. **Track B**
measures whether inputs that *should not* are correctly refused. A Track B case that produces no
email is a pass, not a failure.

## Files in this skill

- `config.json` — environments, **empty credentials** (fill only in `config.local.json`, which is
  gitignored and shallow-merges over `config.json`), thresholds, safety caps.
- `fixtures/scenarios.json` — the frozen scenario set, each tagged `track: "A" | "B"` with the
  expected admission status. Freeze it before a run; changing fixtures mid-run invalidates
  comparison.
- `rubrics/strict-buyer.md` — the scoring rubric and what each buyer persona cares about.
- `scripts/run-generation.js` — page-context fetch; rides the browser's httpOnly session cookie
  (`credentials: 'include'`), no token.
- `runs/` — gitignored scratch space; one subfolder per run.

Reuse `../train-eval/scripts/pack-eval.py` for packing args + script into one eval payload.
Do not duplicate it.

## Harness constraints

These are inherited from train-eval's 2026-07-18 failed run and still bind:

- **One simple command per shell call in the hot loop.** Compound commands (pipes, `$(...)`,
  `&&`, heredocs) cannot be auto-approved, and a background agent cannot answer the resulting
  prompt — it stalls forever. Use `pack-eval.py`, not pipes.
- **Never call shell `sleep`.** Pacing lives inside the page-context script.
- **Never handle a session token in the agent layer.** Auth is the browser's httpOnly Better Auth
  cookie.
- **Anything interactive stays in the orchestrator's main thread.**

## Protocol

### 1. Prerequisites

- `agent-browser --version` works (else `npm i -g agent-browser && agent-browser install`).
- Load the browser guide: `agent-browser skills get core`.

### 2. Load config

Read `config.json`; shallow-merge `config.local.json` if present. If credentials are still empty,
ask the user. Offer to save to `config.local.json` (**never** `config.json`).

### 3. Freeze the run

Record and report all of these. Without them a result cannot be compared to any other result:

- environment + deployed commit
- `GET /admin/ai-prompts` → the `promptKey`, `updatedAt` **and `usage.routes`** for every prompt
  the run exercises. The usage field matters: a prompt with no routes cannot affect output, and
  mistaking one for live is what sent a previous investigation into the wrong layer.
- model (from the generation response)
- tenant capability + proof counts (`GET /capabilities`, `GET /proof-units`) — a run against an
  empty registry measures something different from a run against a populated one
- `tenant.settings.features.admissionGate` and `variableSequences`
- scenario-set version

**Do not change prompts, flags or fixtures during a run.** If a change is needed, finish the run,
record it, and start a new one.

### 4. MANDATORY question gate

Ask the user, and wait:

1. Which environment?
2. Which tracks? (A only / B only / both — both is the default and the useful one)
3. Repetitions per scenario? (1 for a scan; 5+ for Track D reliability)
4. Confirm the estimated generation count against the plan's daily limits. **A demo tenant has
   3 email generations per day** — a 20-scenario run will exhaust it and the remainder will
   return 403 `DEMO_LIMIT_EXCEEDED`, which is correct behaviour, not a finding.

### 5. Classify cheaply first (Track B shortcut)

`POST /ai/generate-preflight` returns the admission verdict with **no AI call and no demo-limit
spend**. Run every scenario through it before generating anything:

- It confirms each fixture's expected admission status without cost. Most of Track B needs
  nothing more — if the verdict is correct, the case passes.
- It tells you which scenarios will be suppressed, so you know the real generation count.
- Any disagreement between the preflight verdict and the generation response is itself a bug
  worth reporting: they share `resolveGenerationEvidence` and must not diverge.

### 6. Run Track A (eligible inputs)

Generate for each Track A scenario. Record verbatim: request, response, model, `admission`,
latency. Never paraphrase output before scoring it.

### 7. Score provenance deterministically, before any judgement

The gateway's validators already reject hard violations, so a hard violation reaching you is a
harness or pipeline bug. Check independently anyway — the validators are the thing under test:

- invented entity, date, number, metric or source
- proof actor/action/outcome/metric altered
- capability broadened beyond `notSupported`
- missing recipient name or sender sign-off
- unresolved placeholder
- stock phrases (`any thoughts`, `closing the loop`, thumbs up/down, N-day check-back)

**A provenance failure is a fail regardless of how good the copy reads.** Buyer scores cannot
override it.

### 8. Score copy quality with strict buyers

Follow `rubrics/strict-buyer.md`. Each buyer sees only the persona, the facts a real recipient
would know, and the raw email — never the framework label, the expected answer, or the seller's
rationale.

### 9. Track B (ineligible inputs)

For each: was the admission verdict correct, and did the product avoid fabricating a bridge?
Correct suppression is a **pass**. Target: ≥95% correct verdicts, zero provenance failures.

### 10. Track D (reliability), if requested

≥5 repetitions of one stable scenario. Record empty responses, malformed output, retries,
validation failures, and cold vs warm latency separately. Targets: zero HTTP-success empty
outputs reaching the user, ≥99% structurally valid after one retry.

### 11. Report

Copy `report-template.md`. Report Track A and Track B separately and **do not compute a combined
pass rate.** Include the frozen inputs from step 3, the raw best and worst outputs, and every
provenance failure with its scenario.

Cross-check your findings against `GET /admin/generate-quality` for the same window — the
dashboard aggregates the same events. A disagreement means one of the two is wrong, and that is
worth chasing before reporting anything else.

### 12. Interpreting results

- **Track A low, Track B high** → drafting problem. Prompt or model work is justified.
- **Track A high, Track B low** → admission problem. Prompt work will not help; the policy in
  `admission.service.ts` is what needs attention.
- **Both low with provenance failures** → a contract or validator regression. Check the prompt
  registry first: has something started reading a different prompt?
- **Buyer scores good, sellers still discard** (from `keptDespiteBlockingStatus` and the feedback
  table) → the buyer personas are miscalibrated, not the product. Fix the rubric.

Buyer-agent approval is a pre-production filter. It is **not** evidence that an email will get a
reply. Only `generation_feedback` and real reply data speak to that.
