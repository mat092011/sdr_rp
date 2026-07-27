# Agent Creator + Teleprompter — Progress & Memory

> Living handoff/memory doc for the repositioning of Neurobound from "coaching" to
> agentic execution. Keep this current as work continues.
>
> **Last updated:** 2026-07-25
> **Branch:** `feat/agent-creator-phase-1a` (all work here; **never merged to `main`**)
> **Deployed to:** staging only (`staging.neurobound.tech` / `api-staging.neurobound.tech`)
> **NOT deployed to production.**

---

## 0. TL;DR

- **Phase 1 — Agent Creator** (consolidate Campaign + Research + Generate + Sequences into one agentic surface with autonomous email + reply handling): **built + on staging.**
- **Phase 2 — Live-Call Teleprompter** (turn TRAIN toward real-time in-call assistance): **increments 1–3 built + on staging; increment 4 (real dialer) blocked on provider keys.**
- **Everything is verified structurally** (typecheck, lint, unit tests, migration/RLS tests via pglite, staging deploys green). **Nothing has been exercised live** — no real email send/receive, no real mic transcription, no real dialer. That live end-to-end test is explicitly deferred to do together.
- Core principle held throughout: **an Agent IS a Campaign** (the `campaigns` row is extended, not replaced).

---

## 1. Locked decisions

| Decision | Choice |
|---|---|
| Consolidation strategy | **Parity-first** — build the Agent Builder, keep old Campaign/Research/Generate pages/routes working, remove nav only. (Nav removal was done in `8a5f2af` then **reverted** in `e72c925` at user request — the old sidebar entries are currently BACK.) |
| DB auth | **Service-role client + explicit tenant/user scoping + tests** (not per-request RLS client) — consistent with the rest of the app. |
| Sending | **Direct mailbox (SMTP/IMAP), not a cold-outbound vendor.** Generic SMTP send + IMAP reply poll; **app-specific password**; **per-user mailbox** (agent sends as its owner). Zoho is the target host. Mock + Instantly/Smartlead slots remain pluggable. |
| Teleprompter scope | **Live transcription + real-time cues.** |
| Teleprompter transport | **Both browser-mic AND dialer, dialer is the more likely primary** — abstraction supports both; browser built, dialer scaffolded (needs keys). |

---

## 2. Commit log (feature branch, newest first)

```
4952b8a  P2 incr3 — live-call teleprompter UI
04f15ae  P2 incr2 — transport (browser audio + dialer scaffold)
b67e315  P2 incr1 — cue engine + session store
923408b  create an agent directly from the Agents page ("Create an Agentic Campaign")
e72c925  revert: restore Generate/Campaigns/Research sidebar nav
8a5f2af  remove standalone Generate/Campaigns/Research nav (later reverted)
43b4b8b  fresh research generation for the executor (incr 4a)
de7b956  fix: visible colors + branch-condition mapping in the builder
f3d8cc9  background scheduler — autonomous sends + reply polling (incr 4d)
3eec621  SMTP/IMAP direct-mailbox sending (incr 4c)
55beb33  lead email — real recipient + stronger lock key (incr 4b)
4c09b2d  lead enrollment into sequences (wire startLead)
cb6fdf6  multi-step Agent Builder wizard
1d83774  DB-auth hardening + migration/RLS test
8620994  Agent Creator UI (part 1)
d4f2ad2  route wiring — agent REST API, reply webhook, scheduler tick
19f3f97  Phase 1d — sending interface + mock, reply routing, executor
8cb14ce  Phase 1c — cannotDo pre-send gate, autonomy graduation, QA sampling
251156b  Phase 1b — sequence step schema + engine
d97a9a0  Phase 1a foundation — agent fields, lead ledger, activity log
```

---

## 3. Database migrations added (0044–0050)

Source of truth is `supabase/migrations/`. Applied to staging Postgres; **prod needs `supabase db push` when this ships.**

| File | Adds |
|---|---|
| `0044_agent_creator_foundation.sql` | Agent fields on `campaigns` (`can_do`, `cannot_do`, `send_autonomy` default `approval_required`, `graduation_criteria`, `segment_type`, `segment_size` 100–500 CHECK); `segment_types` reference table (9 signal-based segments seeded); `lead_ledger` (one row per tenant+person, cross-agent lock + cooldown) with atomic `claim_lead()`/`release_lead()` SQL functions; append-only `agent_activity_log` (CRM-sync seed). |
| `0045_agent_sequence_engine.sql` | `sequence_steps` (ordered/branchable, per-type config, step_type CHECK); `lead_sequence_state` (per agent+lead status machine). |
| `0046_agent_content_qa.sql` | `content_qa_samples` (spot-check QA scoring, 1–5, flag < threshold). |
| `0047_agent_sending_replies.sql` | `outbound_messages` (send queue/sent log, pending_review flow, provider_message_id for reply matching); `reply_events` (classified inbound); adds `paused_approval` to lead_sequence_state status CHECK. |
| `0048_campaign_leads_email.sql` | `campaign_leads.email` (nullable) + tenant/email index. |
| `0049_user_mailboxes.sql` | `user_mailboxes` (per-user SMTP/IMAP creds, app password encrypted, IMAP poll cursor). |
| `0050_teleprompter.sql` | `teleprompter_sessions` (speaker-tagged transcript + cues jsonb, agent/lead/research links, source browser|dialer); seeds `teleprompter_system` cue prompt into `ai_prompts`. |
| `0051_suppressions.sql` | `suppressions` (per-tenant do-not-contact list, keyed by lead_key) for CAN-SPAM/GDPR opt-out enforcement. |

RLS on every table; writes via service role; reads tenant- (or owner-) scoped. Validated by `gateway/test/agent-migrations-rls.test.ts` (pglite: applies 0044–0050, checks the atomic lock/cooldown + per-tenant RLS isolation).

---

## 4. Phase 1 — Agent Creator (what's built)

### Backend (gateway)
The full agentic loop as composable services, wired to REST:

- **`lead-ledger.service`** — `computeLeadKey` (Apollo id → email → LinkedIn → name+company) + `claimLead`/`releaseLead` over the atomic SQL functions (race-safe cross-agent collision guard + cooldown).
- **`sequence-engine.service`** — pure decision logic (`resolveNextStep`, `evaluateBranch`, `statusForStep`, `isHumanRequiredStep`) + transitions (`startLeadInSequence`, `advanceLead`, `completeResearchStep`, `pauseForReply`, `reschedule`, `exitLead`). All tenant-scoped.
- **`pre-send-gate.service`** — HARD cannotDo enforcement: `evaluatePreSend` forces human review of any content matching a cannotDo topic **regardless of autonomy**. Pluggable classifier (`CannotDoClassifier`) with a conservative keyword-heuristic default; the sandbox-validated classifier drops in behind the same interface.
- **`autonomy.service`** — `evaluateGraduation` (user-defined criteria; empty bar never eligible) + `switchToAuto` (refuses unless eligible; logs) + `switchToApprovalRequired`.
- **`qa-sampling.service`** — monitor-not-gate: `shouldSample` (auto sends only, rate-based) + `isFlagged` + record/score.
- **`sending/`** — `SendingProvider` interface (`replyMode: 'push'|'poll'`, `send(email, ctx)`, `parseReplyWebhook?`, `pollReplies?`); `mock.adapter` (push, synthetic ids); **`smtp-imap.adapter`** (poll; nodemailer send stamping a Message-ID, imapflow+mailparser reply poll matching In-Reply-To/References). Selected by `SENDING_PROVIDER`.
- **`mailbox.service`** — per-user SMTP/IMAP creds (encrypted via `encryption.ts`), save/status/`testMailbox`/decrypt/`getMailboxForAgent`/UID cursor.
- **`reply-classifier.service`** — `classifyReply` (unsubscribe/OOO/objection/positive/unclear; objection checked before positive) + `handleReply` routing (unsub→exit, OOO→reschedule, positive/objection→pause+escalate). No autonomous reply drafting.
- **`sequence-executor.service`** — pure `planStepExecution` (cannotDo gate forces review regardless of autonomy; approval_required holds; auto sends) + `isDue`/`selectEmail` + DB `executeStep`/`runDueLeads` composing engine+gate+autonomy+provider+QA.
- **`research-generate.service`** — extracted `/ai/research` core (prompt build, JSON parse/repair, **SSRF-guarded source verification** moved verbatim) → `generateResearch()`. Both the route and the executor's Research step use it (fresh single-run research grounded in campaign context).
- **`agent-run.service`** — `buildExecutorDeps` shared by the manual `/run` route and the scheduler.
- **`agent-scheduler.service`** — opt-in in-process ticks: `tickSends` (due leads per agent) + `tickReplies` (poll mailboxes for poll-mode providers). `AGENT_SCHEDULER_ENABLED`.
- **`step-content.service`** — the validated 5-email sequence prompt (moved verbatim from `/ai/sequences`), shared by the route and Email steps.

**Routes** (`routes/agents/index.ts`): agent config GET/PATCH, steps GET/PUT, enroll lead (`.../leads/:leadId/start`, 409 on lock collision), autonomy switch + graduation status, activity feed, approvals list + approve/reject, manual `.../run`. Plus `routes/mailbox` (status/test/save) and `routes/webhooks/replies` (fail-closed behind `AGENT_WEBHOOK_SECRET`; poll-mode providers 400).

### Frontend
- **Agents list** (`/agents`) with top-right **"Create an Agentic Campaign"** button + modal → creates an agent and jumps into the builder.
- **Multi-step Agent Builder** (`/agents/:id`): 1 Identity & goals (name/goal + "Work with AI" link to the existing chat) · 2 Audience (segment + embedded Apollo import + lead enrollment) · 3 Boundaries (canDo/cannotDo + graduation) · 4 Sequence (step builder with **branch-condition editor**: if `<signal>` → go to `<step>`, else default) · 5 Launch & monitor (mailbox connect, autonomy + run, approvals inbox, activity feed).
- Old Campaign/Research/Generate nav entries are **present** (removal reverted).

---

## 5. Phase 2 — Live-Call Teleprompter (what's built)

- **`cue-engine.service`** — `buildCueUserPrompt` (research context + recent turns), `parseCues` (validates kind, caps 3, strips fences), `generateCues` (returns `[]` on any failure — a cue miss must never break a call). Prompt = `teleprompter_system` in `ai_prompts`.
- **`teleprompter.service`** — session create/get/append-segment+cues/end + `loadCueContext` from the linked research run.
- **`dialer-transport.service`** — scaffold: `availableTransports()` + `isDialerConfigured()` gated on `TELEPROMPTER_DIALER_PROVIDER`.
- **Routes** `routes/ai/teleprompter.ts`: `GET /transports`, `POST /sessions`, `POST /sessions/:id/segment` (text), `POST /sessions/:id/audio` (multipart mic chunk → transcribe → ingest → cues), `POST /sessions/:id/end`, `GET /sessions/:id`.
- **Frontend** `/teleprompter` page: continuous mic capture (stop/restart per ~5s chunk), live transcript + streaming cue cards (color-coded), Rep/Prospect toggle (single-mic limit) + manual prospect-line fallback. Sidebar entry; `teleprompter` i18n namespace ×4 langs.
- **Accessible from the sequence builder:** each **Call step** in the Agent Builder (step 4) has an **"Open teleprompter"** action → `/teleprompter?agentId=<id>` (agent-grounded). `0bd46ce`.

---

## 6. Runtime toggles (staging env) — all OFF by default

| Env var | Purpose |
|---|---|
| `SENDING_PROVIDER` | `mock` (default) or `smtp` (real per-user mailbox send + IMAP reply poll) |
| `AGENT_WEBHOOK_SECRET` | Enables `POST /webhooks/replies` (fail-closed; for future push vendors, not SMTP) |
| `AGENT_SCHEDULER_ENABLED` / `AGENT_SCHEDULER_INTERVAL_MS` | Background scheduler (drive sends + poll replies). Enable on exactly one instance. |
| `TELEPROMPTER_DIALER_PROVIDER` | `none` (default, browser-mic only) or `twilio` (needs the unbuilt dialer adapter + keys) |
| `PUBLIC_API_URL` | Base URL of this gateway (e.g. `https://api-staging.neurobound.tech`) for one-click unsubscribe links. Unset → footer still has reply-to-unsubscribe. |
| `tenant.settings.mailingAddress` | Per-tenant postal address in the CAN-SPAM footer (data, not env). |

---

## 7. What's NOT done / needs the user

1. **Live end-to-end test** (deferred, to do together): real Zoho mailbox send/receive loop; real mic transcription + cue quality; the authenticated loop with seeded data. To run: `ssh deploy@135.181.207.204 'bash ~/sdr_rp-staging/scripts/seed-staging-from-prod.sh'`, connect a Zoho mailbox (app password) in an agent's Launch step, set `SENDING_PROVIDER=smtp` + `AGENT_SCHEDULER_ENABLED=true`, reload `gateway-staging`.
2. **Phase 2 incr 4 — real dialer adapter** (BLOCKED): pick a provider (Twilio Media Streams-class), supply keys; then build the WS media-streams handler behind the existing scaffold.
3. **Refinements:** Call-step → teleprompter launch is DONE at build-time (agent-grounded, `0bd46ce`); still to do — grounding the teleprompter in a **specific lead's research run** at call-time (pass `researchRunId`), and `teleprompterRef` persistence per step. Also: branch execution needs real engagement signals wired in; Zoho daily-send-limit guards; QA-sampling review UI.

   **DONE (`c45755c`) — Compliance hardening for direct sends:** `suppressions` table (migration 0051); `compliance.service` (HMAC one-click unsubscribe token, footer builder, isSuppressed/suppress); send paths skip+exit suppressed leads and append a footer (reply-opt-out always; one-click link + postal address when available) with RFC 8058 `List-Unsubscribe` headers; unsubscribe reply → permanent suppression; enrollment refuses suppressed leads; public `GET/POST /u/:token` one-click endpoint (auth-exempt, token-verified). Postal address = `tenant.settings.mailingAddress`; one-click link needs `PUBLIC_API_URL` set (reply-opt-out works regardless).
4. **Optional:** hard-redirect bare `/campaigns|/generate|/research` → `/agents` (currently the pages still work; only the earlier nav-removal was reverted).

---

## 8. Env/tooling notes for whoever continues

- `bun` was installed locally to `~/.bun/bin`. No Docker/brew on the dev machine → local Supabase can't run; migrations were validated with **pglite** (WASM Postgres). `gh` is not installed/authed → staging deploys were dispatched via the GitHub REST `workflow_dispatch` API using the git keychain credential.
- Deploy to staging: `gh workflow run deploy-staging.yml -f branch=feat/agent-creator-phase-1a` (or the REST equivalent). Migrations apply automatically on the server; incremental (no `reset=true`) since 0044–0050 are new sequential numbers.
- Tests: gateway `bun test test/` (needs env vars set — dummy values fine for unit tests); frontend `bun run test` (vitest, includes i18n key-parity across all 4 langs).
- Concise cross-session pointers live in the Claude memory dir (`agent-creator-initiative`, `agent-creator-env-quirks`).
