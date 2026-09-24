# 2026-09-23 — Live coach hints on the HTTP lane (P3-F4b) + Realtime removal verification

**Author:** Claude Opus 5 (agent), for @OrangeArti
**Task / test IDs:** `P3-F4b` (live coach hints, HTTP lane) · `P3-F4a` (Orb Realtime session body) ·
`F6` (Realtime removed from Train)
**Environment:** staging — `https://staging.neurobound.tech`, gateway
`https://api-staging.neurobound.tech`
**App SHA:** `bef224f` (branch `chore/train-drop-realtime`; `71b6def` carries the change under test)
**`promptsVersion`:** `v2026.09.22-1` · `promptsSource: "dir"` · `lastPromptLoad.ok: true`
**`promptContractHash`:** `af8b51f0f5ae0d19`
**Model under test:** `AI_COACH_HINT_MODEL` = `gpt-5.6-luna` (new per-call-site pin)

---

## 1. Method

The `train-eval` harness drives Train through the browser UI. **That path was unavailable on
staging** — see §4 — so the run was done over plain HTTP with the same authentication the harness's
`generate-assets.mjs` uses: `POST /api/auth/sign-in/email`, keep the Better Auth session cookie,
send Caddy's basic-auth as a separate `Authorization: Basic` header.

Probe: `.agents/skills/train-eval/runs/20260923-coach-hint/coach-hint-probe.mjs` (run artifacts are
gitignored, so the numbers below are inlined per this folder's README).

```bash
node .agents/skills/train-eval/runs/20260923-coach-hint/coach-hint-probe.mjs
```

Per locale ∈ {en, de, ru, uk}: one real `cold_call × difficulty 2` call through `POST /ai/chat` —
turn 0 `[CALL_CONNECTED]` plus 4 scripted seller turns, 2.5 s pacing — then one
`POST /ai/coach-hint` over the resulting 9-turn transcript. Locales are spaced 21 s apart so each
clears the server throttle. One deliberate back-to-back pair (en) exercises the throttle.

Usage rows read directly on the staging DB over SSH (`~/.seed-staging.env` → `psql`).

---

## 2. Results

### 2.1 Hints, n = 1 per locale (4 total)

| Locale | HTTP | Latency | Model | Hint |
|---|---|---|---|---|
| en | 200 | 2150 ms | `gpt-5.6-luna` | "Acknowledge attribution concern, then propose a controlled pilot comparing trained reps' ramp metrics against a matched cohort." |
| de | 200 | 1460 ms | `gpt-5.6-luna` | "Erkenne den bestehenden Ansatz an und frage nach messbaren Kriterien, anhand derer ein Wechsel bessere Ergebnisse beweisen müsste." |
| ru | 200 | 2338 ms | `gpt-5.6-luna` | "Признайте сомнение и предложите конкретное доказательство: коротко покажите кейс с измеримым сокращением времени выхода на план." |
| uk | 200 | 1929 ms | `gpt-5.6-luna` | "Визнайте запит і запропонуйте короткий релевантний кейс із базовим показником, результатом та методикою вимірювання." |

Latency n = 4: min 1460 ms, max 2338 ms, median ≈ 2040 ms.

Against the acceptance criteria:

- **Language** — every hint is in the requested UI language. ✅
- **Length** — 15–18 words each, under the 20-word target and the 240-char `sanitizeHint` cap. ✅
- **No preamble, no wrapping quotes, no markdown.** ✅
- **Addresses the live objection** rather than narrating the call — all four pick up the prospect's
  last turn (attribution doubt / proof / existing approach). ✅
- **Never leaks into the transcript** — structurally impossible now: the hint is a separate response
  body, not a turn. Confirmed: `session.transcript` is built only from `/ai/chat` replies.

Warmth accumulated normally alongside (en 7, de 7, ru 6, uk 7 from a start of 5) — no warmth-flat,
and the hint request did not disturb the turn that followed it.

### 2.2 Throttle (server-authoritative)

Second request 1 s after a served hint:

```json
{ "hint": null, "throttled": true, "retryInMs": 19688 }
```

HTTP 200, **58 ms** — two orders of magnitude below a served hint, i.e. no provider call was made.
✅

### 2.3 Usage accounting

```
event_type | kind       | count
call_turn  | (null)     | 25      <- ordinary Train turns
call_turn  | coach_hint |  7      <- 4 from this run, 3 from an earlier client
```

The four rows from this run, with the throttled request falling between the 1st and 2nd:

```
15:03:55  {"kind":"coach_hint","callType":"cold_call","credentialSlot":"train"}
15:04:37  {"kind":"coach_hint","callType":"cold_call","credentialSlot":"train"}
15:05:19  {"kind":"coach_hint","callType":"cold_call","credentialSlot":"train"}
15:05:59  {"kind":"coach_hint","callType":"cold_call","credentialSlot":"train"}
```

- Throttled request wrote **no** usage row. ✅
- `credentialSlot: "train"` on every row — the hint resolves the **Train** credential slot (E13,
  migration `0018`), not the shared text slot. This was the easiest thing in the rebuild to get
  wrong; it is correct. ✅
- `call_turn` now carries two meanings. Any hand-written `call_turn` count must add
  `metadata->>'kind' IS NULL` — demonstrated by the split above. (Risk R-i, as designed.)

### 2.4 Realtime removal

| Check | Result |
|---|---|
| `POST /ai/realtime-session`, **authenticated** | `404 {"message":"Route POST:/ai/realtime-session not found"}` ✅ |
| `POST /ai/assistant-session` (Orb) | route still present ✅ |
| `GET /prompt-contract` | `coach_hint` present, `realtime_coach_hint` absent ✅ |
| Migration `0025` | applied on deploy; no tenant carries `features.realtimeTrain` ✅ |

The 404 is the meaningful form of this check — an unauthenticated probe returns 401 for every path,
because auth runs before routing.

---

## 3. Comparison

No prior figure exists: `P3-F4b` has been `⬜` since 2026-07-12 because the harness is HTTP-only and
the feature lived on the Realtime lane. **This is the first run of it, and the first time it was
possible.** These numbers are therefore the baseline for in-call hint latency.

Turn latency alongside the hints showed no `llmTtfbMs` regression against
[measurements.md](../measurements.md); the hint is issued after a completed exchange, off the
critical path.

---

## 4. Why the harness could not drive the UI — automation artifact, not a product defect

`agent-browser`'s headless Chrome (`navigator.webdriver: true`) renders an empty `#root` on every
non-marketing staging route — `/login`, `/dashboard`, `/train`, authenticated or not. Marketing
routes render normally. Captured stack:

```
Error: useAuth must be used within AuthProvider
  at ge  (assets/index-D5pDLerh.js)        <- useAuth
  at Ca  (assets/AppSidebar-BHSAIk-z.js)   <- AppSidebar
then: NotFoundError: Failed to execute 'removeChild' on 'Node'
```

`AppSidebar` mounts only off-marketing, which matches exactly which routes fail. The throw reaches
`window`, so React unmounts the whole root — a blank page rather than an error boundary.

**The owner tested the same build manually in a normal browser on 2026-09-23 and everything renders,
including the coach hints.** Two `call_started` rows from that session confirm it, both carrying
`"mode": "http"` and no Realtime — an independent, real-browser confirmation of F6.

So this is an artifact of the automation browser against the staging origin, not a regression. It is
recorded here because it makes `train-eval` unable to drive Train on staging, and the next person to
reach for the harness will hit it.

What was ruled out while chasing it (worth keeping — it is most of a root-cause analysis):

- **Not the bundle.** All **86** JS assets on the staging server are byte-identical (sha256) to a
  local build of the same commit, and that same `index-D5pDLerh.js` renders `/login` correctly in the
  *same headless browser* when served from `localhost:4173`.
- **Not stale or mixed assets, not a service worker, not React or `AuthContext` duplication** — one
  `react-vendor` chunk, one entry chunk, identical module set loaded in both places, no SW
  registrations, no caches.
- **Not the session response.** Staging returns `200 null` from `/api/auth/get-session`; replaying
  that exact response from a local mock still renders.
- **Not language, not the served HTML.** `uk-UA` in both; staging's `app.html` differs from the local
  shell by one `<meta name="robots">` line.

The remaining variable is the staging origin itself (Caddy basic-auth, driven with credentials
embedded in the URL) combined with headless Chrome. Marketing pages load fine over that same URL, so
basic-auth is not wholesale broken.

**The `main`-on-staging control could not be run.** `migrate.ts` refuses it:

```
[db:migrate] Applied migration file is missing: 0025_drop_realtime_train_flag.sql
```

The runner aborts before the build when a recorded migration is absent from the checkout, so staging
kept serving the branch. Running the control would need `-f reset=true`, which wipes staging data
including other consultants'. Not worth it for an automation artifact.

---

## 5. Verdict

**`P3-F4b` — PASS.** Every acceptance criterion met; the two UI criteria rest on automated tests
plus the owner's manual check on staging.

Verified here: hints in all four locales, length and register, the server-authoritative throttle,
usage accounting, credential-slot resolution, and the absence of the Realtime route. Verified by the
owner manually in a browser: hints appear on a live call.

Covered by automated tests rather than a staging run:

- The coach panel renders **without** opening the transcript — the exact regression that hid the
  feature for a quarter. `frontend/src/__tests__/activeCallScreen.hints.test.tsx`, "shows the coach
  without the transcript being opened".
- *Hide coach* suppresses requests as well as display — `useCoachHints.test.ts`, "sends nothing while
  the coach is hidden".

**`metadata.hintCount` — confirmed.** The owner ran a full Train call on staging through to the
post-call report (ru, `demo`, male persona, HD/Cartesia, difficulty 1; 15:23:41 → 15:26:02 UTC):

```
coach_hint rows inside the call window : 4
completion row metadata                : {"mode": "http", "hintCount": 4, "bargeInCount": 4}
call_completed                         : {"grade": "D", "turnCount": 9, "finalWarmth": 4, "aiMs": 14272}
```

The count matches the hints actually served — `coach.hintCount` increments only on a delivered hint,
so throttled and failed requests do not inflate it. `mode` is the literal `"http"`, and
`bargeInCount` still flows, so removing the Realtime branch from `completionUsage` did not disturb
the neighbouring fields. ✅

## 6. Follow-ups

1. Copy the §2.1 latency figures into [measurements.md](../measurements.md) (n = 4, 2026-09-23) as the
   first in-call hint baseline.
2. If `train-eval` is needed against staging again, the headless blank-page artifact in §4 has to be
   solved first — otherwise the harness cannot reach `/train`. It does not affect real browsers.
3. AGENTS.md §3 is satisfied for the prompt/model change by this report; `P3-F4a` (Orb Realtime
   session body) is pinned by the rewritten adapter test and still needs its own live check before
   prod.
