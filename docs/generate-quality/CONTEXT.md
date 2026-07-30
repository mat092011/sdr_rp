# Generate Quality — Context & Handoff

> Living handoff doc for the Generate/Research quality work. Keep it current.
>
> **Last updated:** 2026-07-30 (rev 2)
> **Branch:** `feat/generate-quality-phase-1` (branched from `main`, 16 commits, pushed)
> **Deployed:** nowhere. Not on staging, not in production.

---

## 0. TL;DR

Generate was not hitting a prompt-writing ceiling. It was hitting a **context, routing,
validation and measurement** ceiling. This branch fixes the routing and context-transfer
defects, adds evidence admission with a constructive no-send, moves hard rules out of prompts
into code, and makes the result measurable.

Everything behaviour-changing is **flag-gated and off by default**. The branch is safe to merge
and deploy without changing what users see; the flags are how you turn it on.

---

## 1. Source documents — NOT in this repo

Two documents drove this work. Both live outside the repository:

- `~/Downloads/2026-07-28_generate_quality_wall_root_cause.md` — the diagnosis
- `~/Downloads/2026-07-29_agent_based_generate_quality_spec.md` — the proposed system (§1–§25)

The `analysis/*` artifacts they cite (`production-context-contracts.json`,
`run_generate_pipeline_diagnostics.mjs`, …) **do not exist in this repo** — that analysis ran in a
separate workspace, which is why the root-cause doc inferred backend behaviour from deployed
bundles rather than reading source.

Ask the user for these files if you need them; do not reconstruct them.

---

## 2. Corrections to the source docs

Both docs are accurate about **production** (`main`). Two things to know:

1. **§5.1's file reference is right for `main`, wrong for `feat/agent-creator-phase-1a`.** On
   `main`, `buildSystemPrompt()`/`buildUserPrompt()` were inline in `routes/ai/sequences.ts`. On the
   Agent Creator branch that logic had been extracted to `services/step-content.service.ts` and
   shared with the autonomous send path. **This branch is off `main`, so the simpler picture
   applies.**
2. **Agent Creator is a separate, unrelated project** (user confirmed). Do not entangle the two.
   That branch is 29 commits ahead of `main` with its own migrations `0044`–`0051`; ours start at
   `0052` deliberately to avoid collision in either merge order.

---

## 3. Locked decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | Work off `main`, ignore Agent Creator | Separate project; its shared-service refactor doesn't apply here |
| 2 | Sequence prompts live in the `ai_prompts` DB table | Matches every other prompt; revives the dead editable keys |
| 7 | **§7's twelve "agents" are deterministic services + one model call** | The agents were a workaround for untyped data. §8's own contracts remove the untyped data: once `candidateWorkflows` and `supported_workflows` are arrays, capability fit is set intersection, not judgement. Only the writer needs a model. |
| — | Admission is **advisory by default** | Spec §14.2 wants ≥95% admission accuracy before trusting the gate; that can't be measured without first observing decisions on real traffic |

---

## 4. THE load-bearing invariant

**Absent data never blocks.** Read this before touching admission, capability selection, or
validation.

Signals from research runs created before `0053` have no typed fields. A tenant who hasn't filled
in the capability registry has no reviewed rows. Both must behave **exactly as they did before
this work existed**, or every existing tenant breaks the day it ships.

Concretely:
- `matchOwner()` returns `'unknown'`, never `'mismatch'`, when either side gives nothing to compare
- `isStale(undefined)` is `false` — a missing date is missing data, not staleness
- only `verified === false` blocks; `undefined` does not
- `selectCapability()` returns `evaluated: false` for an empty registry, and the routes pass
  `capabilityFit: undefined` in that case

Several tests exist purely to pin this. If one starts failing, do not "fix" it by relaxing the
assertion — you are about to break every legacy tenant.

---

## 5. What's built

### Migrations (`0052`–`0056`)

| File | Adds |
|---|---|
| `0052_sequences_prompt_cleanup.sql` | Resets `sequences_system` / `sequences_user_template` to known-good text with the six legacy instructions removed. Full replacement, not `replace()` — a previous mitigation copied `generate_system` over these rows in prod/staging, so current content can't be assumed. |
| `0053_research_typed_signals.sql` | Research emits `eventDate`, `sourceQuality`, `directness`, `candidateOwners`, `candidateWorkflows`, `whyNow`, `doesNotProve` |
| `0054_capability_registry.sql` | `tenant_capabilities` + `proof_units`, RLS-scoped, `reviewed` status required at runtime |
| `0055_sequence_variable_length.sql` | `{{sequenceLength}}` parameter in the sequence template |
| `0056_generation_feedback.sql` | Append-only seller feedback: accepted / edited / discarded, with edit ratio |

### Gateway services

| File | Role |
|---|---|
| `signal-context.service.ts` | Resolves `(researchRunId, signalId)` from the persisted run — **server-side, not trusted from the request body**. Renders `doesNotProve` as an explicit prohibition. |
| `admission.service.ts` | Deterministic sendability policy. Order matters: `capability_mismatch` → `wrong_owner` → `needs_research` → `send_timing_only` → `send`. |
| `capability.service.ts` | CRUD + `selectCapability` (workflow set intersection) + `selectProof` (fit grading) + prompt-line builders |
| `output-validation.service.ts` | Hard checks reject copy; soft checks are logged only |
| `quality-metrics.service.ts` | Pure aggregation over `usage_events` rows |
| `prompt-registry.ts` | Declares which routes read which prompt keys |
| `generation-evidence.service.ts` | **Shared by both generate routes AND the preflight** — one resolver, so they cannot disagree |
| `campaign-readiness.service.ts` | Scores whether a campaign has the context Generate needs |
| `feedback.service.ts` | Seller accept/edit/discard + server-side edit distance |

### The six legacy instructions removed from the sequence prompt

These were **prescribed by the prompt**, not model drift — which is why prompt iteration kept
failing to remove them: the channel bump, `Any thoughts?`, the 30-day check-back, thumbs up/down,
`closing the loop`/`last note`, and `No signal → infer from title and company`.

### UI

`SignalCard` typed metadata (incl. a `doesNotProve` caution block) · Generate `AdmissionPanel`,
`PreflightPanel` (silent when evidence is fine) and `FeedbackBar` · Profile `CapabilityRegistry` +
`ProofLibrary` · Campaign `ReadinessPanel` · superadmin `GenerateQualityTab` · prompt-usage badges
in `AiPromptsTab`.

### Evaluation

`.agents/skills/generate-eval/` — the §13 Quality Lab. Its central rule: **score eligible and
ineligible inputs separately.** 13 frozen scenarios; uses `/ai/generate-preflight` to classify
them without spending generations.

---

## 6. Feature flags (`tenant.settings.features`)

| Flag | Off (default) | On |
|---|---|---|
| `admissionGate` | Verdict computed, returned, logged. Never suppresses. | Blocking statuses return HTTP 200 with `admission` and a null body; the UI renders remediation |
| `variableSequences` | Always 5 touches | Length follows `allowedSequenceLength(admission)` |

The **output validators are always on** — a missing greeting name or a leaked `{{placeholder}}` has
no legitimate version. They reject only after one repair attempt that tells the model exactly what
broke.

---

## 7. Two subtle bugs already found — don't reintroduce

1. **`'director'` contains `'cto'`.** Naive substring matching ranked *Director of Sales* as C-suite
   (seniority 5, not 3), corrupting every owner-fit comparison involving a director. Fixed with
   `containsMarker()`, which requires word boundaries for single-word markers.
2. **Blanket C-level adjacency made `wrong_owner` unreachable.** An earlier rule treated any C-level
   recipient as adjacent to every function, so a CFO counted as a fit for a sales-ramp signal — the
   gate failed open for exactly the recipients it most needs to protect. Seniority no longer confers
   cross-functional ownership. If a signal reaches another function, Research must name that role in
   `candidateOwners`.

---

## 8. Not built yet

- **Multi-candidate generation + strict-buyer ranking (§7.10, Phase 6)** — the last major spec
  item. Triples AI cost per generation, so it needs a product decision rather than a unilateral
  build. Everything it depends on (validators, briefs, admission) now exists.
- **Persisted message briefs (§8.5, DoD item 8)** — the brief is currently assembled in-memory by
  `buildContextLines()` and not stored, so "regenerate from the same brief" re-runs admission and
  history is not byte-reproducible.
- **`capability_mismatch` preview on signal cards (§11.3)** — deliberately skipped; labelling a
  signal "usable"/"wrong owner" in Research needs the admission logic to run there too.
- **Quality Lab skill (§13)** — dev tooling, modelled on `.agents/skills/train-eval`.

---

## 9. Deployment

- **Migrations are not applied by deploy.** `bunx supabase db push` after merging.
- **Staging is blocked** (as of 2026-07-30): its DB carries migration `0044` from
  `research/cartesia-tts-migration`, which this branch doesn't contain. Supabase requires local
  migration history to be a superset of what's applied remotely, so an incremental deploy fails with
  *"Remote migration versions not found in local migrations directory"*. The fix is
  `-f reset=true`, which **wipes other consultants' staging data** — the user is coordinating this.
- `gh` is not installed locally; staging deploys go via the GitHub REST `workflow_dispatch` API using
  the git keychain credential.

---

## 10. Verification

```bash
bun run typecheck && bun run lint

# Gateway tests need env vars set; dummy values are fine.
cd gateway && SUPABASE_URL="http://127.0.0.1:54321" SUPABASE_SERVICE_ROLE_KEY="dummy" \
  ENCRYPTION_KEY="$(printf '0%.0s' {1..64})" CORS_ORIGIN="http://localhost:5173" \
  FRONTEND_URL="http://localhost:5173" bun test test/

cd frontend && bun run test
```

Current: **192 gateway tests, 27 frontend, all green.** i18n parity is checked at every step across
`en`/`de`/`ru`/`uk` — the vitest suite enforces it, and new keys must be added to all four.

---

## 11. Definition of Done (spec §23)

| # | Requirement | Status |
|---|---|---|
| 1 | Sequence UX and Framework D use one canonical service + prompt source | done |
| 2 | No super-admin prompt field falsely appears active | done (prompt registry) |
| 3 | Research passes a stable typed signal reference to Generate | done |
| 4 | Tenant product knowledge resolves to reviewed capabilities | done |
| 5 | Proof stored and selected atomically | done |
| 6 | Every request receives an explicit admission result | done |
| 7 | Ineligible cases can return no-send with remediation | done (flag-gated) |
| 8 | Every sendable case has an **immutable message brief** | **not done** — assembled in memory by `buildContextLines()`, never persisted |
| 9 | Sequence length is evidence-dependent | done (flag-gated) |
| 10 | Every model result passes validation or fails closed | done |
| 11 | Eligible and ineligible cases scored separately | done (`generate-eval`) |
| 12 | Strict buyer agents rank only valid candidates | **not done** — needs multi-candidate generation |
| 13 | Seller actions attributable to the decision chain | done |
| 14 | Staging/prod release evidence | blocked on staging migration divergence |

## 12. Commits
```
6105cc0  prompt runtime registry — which routes read each prompt
e29218b  segmented generate-quality dashboard
63cd03a  proof library UI
f86f5dd  sequence length follows the evidence (0055)
e4210cd  capability registry CRUD and review UI
b9f5fff  capability registry and atomic proof units (0054)
782c000  evidence admission with advisory no-send
ccd5eb0  surface typed signal metadata on signal cards
a5ccf31  ground sequence generation in real prompts and typed signals (0052, 0053)
```
