# Generate Quality — Context & Handoff

> Living handoff doc for the Generate/Research quality work. Keep it current.
>
> **Last updated:** 2026-07-30 (rev 3 — merged `origin/main`, ported to Kysely/Better Auth)
> **Branch:** `feat/generate-quality-phase-1` (branched from `main`, 21 commits + the merge)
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

### Migrations (`db/migrations/0004`–`0009`)

Renumbered from `0052`–`0057` when `supabase/migrations/` was retired; see §8b.

| File | Adds |
|---|---|
| `0004_sequences_prompt_cleanup.sql` | Resets `sequences_system` / `sequences_user_template` to known-good text with the six legacy instructions removed. Full replacement, not `replace()` — a previous mitigation copied `generate_system` over these rows in prod/staging, so current content can't be assumed. |
| `0005_research_typed_signals.sql` | Research emits `eventDate`, `sourceQuality`, `directness`, `candidateOwners`, `candidateWorkflows`, `whyNow`, `doesNotProve` |
| `0006_capability_registry.sql` | `tenant_capabilities` + `proof_units`, `reviewed` status required at runtime. No RLS — tenant scoping is the gateway's job. |
| `0007_sequence_variable_length.sql` | `{{sequenceLength}}` parameter in the sequence template |
| `0008_generation_feedback.sql` | Append-only seller feedback: accepted / edited / discarded, with edit ratio |
| `0009_message_briefs.sql` | Immutable brief per generation (incl. the exact `contextText`), `message_brief_id` on emails + feedback, `alternative_selected` action |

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
| `candidate-selection.service.ts` | How many variants to request, and which are not near-duplicates |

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
| `multiCandidate` | One email per request | Medium-evidence cases get 2 variants in **one** call; seller picks |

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

### Known gap — most of the output validators only speak English

`STOCK_PATTERNS`, `FALSE_CONTACT_PATTERNS` and `INTERNAL_PROCESS_PATTERNS` in
`gateway/src/services/output-validation.service.ts` are English regexes, so eleven violation codes
are structurally unreachable for Russian and Ukrainian copy. Measured 2026-08-18:

| body | result |
| --- | --- |
| EN — "I left you a voicemail last week. Just checking in. Any thoughts?" | **502** — `stock_other_channel` (hard) + two soft |
| UK — «Залишив вам голосове повідомлення минулого тижня. Просто уточнюю.» | 200, no violations |
| RU — «Звонил вам на прошлой неделе, оставил голосовое.» | 200, no violations |

`stock_other_channel` is **hard**, so this is not only a measurement gap. The system has no voice
or LinkedIn channel, so a Russian or Ukrainian email claiming a prior call is a fabricated prior
contact that ships to the prospect, while its English twin is rejected. The remaining codes are
soft, which makes every stock-phrase and invented-internal-process rate read as a flat zero for
those languages — indistinguishable from those languages being clean.

**This is not a translation job.** `\bclosing the loop\b` has no Ukrainian counterpart, and what a
Russian cold email actually overuses is a different list that has to come from reading real RU/UK
output — the same way the English list came from live copy, not from a thesaurus. The
`INTERNAL_PROCESS_PATTERNS` heuristics additionally lean on English word order and need rewriting
per language rather than translating.

So the corpus comes first. `usage_events.metadata.language` and `message_briefs` already hold it.

Same class of defect, already fixed on 2026-08-18: `trigrams()` tokenized `a-z0-9` only, which left
`touch_not_novel` unable to fire for Cyrillic at all and shredded German umlaut words into shared
fragments. It now tokenizes `\p{L}\p{N}`. The three pattern arrays above are what remains of that
shape.

### Optional follow-ons

Nothing from the spec's Definition of Done remains. Optional follow-ons:

- **Variants for sequences.** Only the single-email route offers them; a 5-email sequence × 2
  variants is a lot of output tokens for a choice the seller may not want.
- **"Regenerate from the same brief"** — `0057` stores what is needed, but no UI uses it yet, so
  regeneration still re-runs admission.
- **Buyer-panel model routing** — `generate-eval`'s panel is the one workload genuinely suited to a
  cheap model (offline, fixed rubric, 13 scenarios × 6 personas). Needs a config-driven model with
  a fallback to `AI_DEFAULT_TEXT_MODEL`, since tenants bring their own keys and
  `services/ai/model-parameters.ts` pattern-matches model families for per-model quirks.
- **`capability_mismatch` preview on signal cards (§11.3)** — deliberately skipped; labelling a
  signal "usable"/"wrong owner" in Research needs the admission logic to run there too.
- **Quality Lab skill (§13)** — dev tooling, modelled on `.agents/skills/train-eval`.

---

## 8b. DONE: port to Kysely / Better Auth

`origin/main` merged in on 2026-07-30. Typecheck, lint, build and both test suites are green.
Main had changed the foundation in three commits: `9741e05` (PostgREST → Kysely), `8520d58`
(Supabase Auth → Better Auth), `36e8350` (Supabase deleted; migrations moved to `db/migrations/`
and **applied on deploy**).

### 1. Six merge conflicts — both sides kept

`CLAUDE.md`, `frontend/src/api/gateway.ts`, `GeneratePage.tsx`, `ProspectForm.tsx`,
`gateway/src/routes/ai/generate-emails.ts`, `gateway/src/routes/ai/sequences.ts`.

Main's `prospectEmail`, output-language selection and `emailLanguageInstruction` now sit on top of
this branch's evidence pipeline. Two resolutions were judgement calls rather than unions:

- **`GenerateResult.sequence`** carries main's `importId`/`prospect` (the Outreach import handoff)
  *and* this branch's `admission`/`briefId`. A suppressed sequence still returns `kind: 'suppressed'`,
  so the import affordance never renders for output that was never generated.
- **`tenant.about` on the single-email path.** Main added it directly to `contextLines` because
  Generate could not otherwise describe the product honestly. It is now passed through
  `buildContextLines({ aboutSender })`, which **drops it once a reviewed capability exists** — the
  same rule the sequence system prompt already applied. Sending both would put the marketing
  narrative back into buyer-facing copy, which is the thing the registry replaced.

### 2. The four `supabaseAdmin` files are converted

`capability.service.ts`, `feedback.service.ts`, `generation-evidence.service.ts` (`persistBrief`)
and the `/admin/generate-quality` query in `routes/usage/index.ts`. As predicted, the last one
auto-merged without a conflict marker and was caught by typecheck, not by git.

Two traps that bit, beyond the ones main's CLAUDE.md lists:

- **`created_at` comes back as a `Date`, not an ISO string.** `compareQuality()` splits its window
  with `String(a.created_at).localeCompare(...)`, which sorts correctly on ISO strings and
  *silently wrongly* on `Date.toString()`. The route now maps `created_at` to `.toISOString()`
  before handing rows to the pure aggregation. Nothing fails loudly if this is undone.
- **`capabilityPatch`/`proofPatch` were `Record<string, unknown>` builders.** Kysely will not accept
  those into `.set()`, and casting would have thrown away the column-name checking that is the
  reason to port at all. Both are now explicit typed partials.

`json<T>()` turned out not to be needed: the new tables use `text[]`/`uuid[]`, which node-postgres
handles natively. No jsonb columns were added.

### 3. Migrations relocated, renumbered, RLS stripped

`supabase/migrations/0052`–`0057` → `db/migrations/0004`–`0009`. The `supabase/` directory is gone.
Every `ENABLE ROW LEVEL SECURITY` and `CREATE POLICY` was deleted and replaced with a comment
pointing at the gateway's obligation. All reads of the four tables carry an explicit
`.where('tenant_id', '=', tenantId)`.

**Applied and verified**, but not against a server: this machine has no Postgres, docker or brew, so
the full chain `0000`–`0009` was replayed against an in-process PGlite (Postgres 18.3 compiled to
WASM) in file order, each file in its own transaction. All ten applied cleanly; the four tables and
the three columns `0009` adds to existing tables are present; `pg_class.relrowsecurity` is false
everywhere and `pg_policies` is empty. The live schema was also diffed against
`gateway/src/types/db.ts` — every column name and nullability matches, including
`proof_units.metric_value` and `generation_feedback.edit_ratio` as nullable `numeric`.

Two gaps that harness cannot close:
- **PGlite is PG 18.3; the server runs 17.** Fine for syntax and reference checking, not a guarantee
  of version-specific behaviour.
- **pg_cron is absent**, so `0001` and `0003` took their no-op branches. They are written to do
  exactly that where the extension or the grant is missing, so this is the designed path, not a
  skipped test — but the pg_cron branches themselves remain unexercised here.

`bun run db:migrate` against a real Postgres is still worth doing once one is available.

### 4. New tables declared in `gateway/src/types/db.ts`

`tenant_capabilities`, `proof_units`, `generation_feedback`, `message_briefs`, plus
`campaign_emails.message_brief_id` and `generation_feedback.variant_index`.

---

## 9. Deployment

- **Deploys now apply migrations.** `deploy.yml` runs `bun scripts/migrate.ts` on the server before
  the build, so a failing migration aborts the deploy with the previous release still serving.
  Never edit an already-applied migration — the runner checksums them.
- `gh` is not installed locally; staging deploys go via the GitHub REST `workflow_dispatch` API using
  the git keychain credential.

### Staging is still blocked — the collision survived the Supabase removal

An earlier revision of this doc claimed the Supabase-era staging block (divergent migration `0044`,
`reset=true` wiping other consultants' data) no longer applied. **That was wrong.** The mechanism
changed — Supabase's "remote history must be a subset" check became `scripts/migrate.ts`'s checksum
guard — but the failure class is identical.

A deploy of this branch on 2026-07-30 (run `30573773960`) failed at the migration step:

```
[db:migrate] Applied migration file is missing: 0004_cartesia_provider_credentials.sql
```

Staging was last deployed from `research/cartesia-tts-migration`, which applied its own `0004`.
This branch's `0004` is `0004_sequences_prompt_cleanup.sql`. The runner refuses when an *applied*
migration has no file in the checked-out tree, so **renumbering this branch does not fix it** — any
branch that lacks cartesia's `0004` fails the same way.

Nothing was mutated: the failure precedes the migration write, the build and the pm2 reload, so
staging kept serving the cartesia branch.

The only in-workflow fix is `reset=true`, which drops schema objects and reseeds from prod —
**destroying the cartesia branch's staging data and anyone else's**. As of 2026-07-30 this is
deliberately not done; the cartesia branch owner has to be consulted first. Two branches now both
claim `0004` in the new numbering, so this recurs until the numbering is coordinated or staging is
reset once both branches are represented.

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
| 8 | Every sendable case has an **immutable message brief** | done (`0057`) — stores the exact `contextText`, not just references |
| 9 | Sequence length is evidence-dependent | done (flag-gated) |
| 10 | Every model result passes validation or fails closed | done |
| 11 | Eligible and ineligible cases scored separately | done (`generate-eval`) |
| 12 | Strict buyer agents rank only valid candidates | done, **redesigned** — the seller ranks in-product; the buyer panel grades releases in `generate-eval`. See §13. |
| 13 | Seller actions attributable to the decision chain | done |
| 14 | Staging/prod release evidence | blocked on staging migration divergence |

### Why §12 was redesigned rather than built literally

The spec's ranker is a panel of buyer agents scoring candidates in the request path. Built
literally that is 3 writer calls + 3 ranking calls per persona — six or more model calls where
there was one. The redesign keeps the benefit at roughly 1.05–1.15× current cost:

1. **One call, N variants.** The assembled context dwarfs a 60-80 word email, so N calls pay for
   it N times. That, not the model tier, is where multi-candidate cost lives.
2. **The seller ranks.** Their pick is free and is better evidence than a model's opinion — and
   the spec itself says buyer scores are a release filter, not market evidence. The panel stays in
   `generate-eval`.
3. **Only medium evidence gets a choice.** High-evidence first attempts passed 9/10; blocking
   cases should not generate at all.

`variantsRequested` vs `variantsOffered` in telemetry measures how often the model returns a false
choice — that gap is what should decide whether the flag stays on.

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
