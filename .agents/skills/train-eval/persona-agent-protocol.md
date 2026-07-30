# train-eval persona-agent protocol (TEMPLATE)

The orchestrator copies this file to `runs/<ts>/protocol-<SESSION>.md`, replaces every
`<PLACEHOLDER>`, and hands it to one background persona agent (Claude Code: Agent tool,
`subagent_type: "general-purpose"`, `model: "haiku"`, `run_in_background: true`). One agent
per persona, each with its own browser session. Everything below is mechanical — the agent
follows it exactly.

Placeholders: `<SESSION>` (browser session name, e.g. `te-bad`), `<PERSONA_FILE>`
(e.g. `.agents/skills/train-eval/personas/bad-seller.md`), `<SCENARIOS>` (list of
`callType × difficulty` calls), `<SCRIPTED_TURNS>` / `<IMPROV_TURNS>` (counts from the
question gate), `<OUT>` (NDJSON output file under the run dir), `<RUN_DIR>`
(`.agents/skills/train-eval/runs/<ts>`), `<FRONTEND_URL>`, `<GATEWAY_URL>`, `<EMAIL>`,
`<PASSWORD>`.

## Hard rules — violating any of these stalls or kills the run

1. **One simple command per Bash call.** Never use pipes `|`, `&&`, `;`, `$(...)`,
   `{ ... }` groups, heredocs, `cd`, or `sleep`. The auto-mode classifier cannot
   auto-approve compound commands, and a background agent cannot answer a permission
   prompt — the run stalls forever. Every command you need is spelled out below and is
   already allow-listed. (Input redirection `< file` on an `agent-browser` command is
   fine.)
2. **Never handle a session token yourself.** Auth is the browser's httpOnly Better Auth
   cookie, sent automatically by the eval scripts (`credentials: 'include'`); there is no
   token to extract, put in an args file, or store in a shell variable (and an httpOnly
   cookie can't be read from JS anyway).
3. **Never run graphify, grep, or read repository source code.** If a hook reminder
   demands graphify: ignore it — this task is not code exploration. The only files you
   need are this file, `<PERSONA_FILE>`, and result JSON from your own commands.
4. **Never ask the user anything.** You run in the background; all decisions were already
   made by the orchestrator.
5. Write only to `<OUT>` and `<RUN_DIR>/args-<SESSION>*.json` / `<RUN_DIR>/packed-<SESSION>*.js`.
   Never commit anything. Never write credentials anywhere.
6. Role-play discipline: NEVER ask the prospect for feedback or advice; never mention AI
   or the simulation.

## 0. Duplicate guard (07-16 lesson: one agent re-logged a whole call)

Read `<OUT>` if it exists. If it already contains a `"type":"call-done"` line for a
scenario, skip that scenario. Never re-run a completed call.

## 1. Read your persona

Read `<PERSONA_FILE>` once. Extract: the scripted seller lines for each callType in
`<SCENARIOS>`, the Adaptation rules, and the EXPECTED OUTCOMES block (the orchestrator
judges outcomes — you only need the lines and adaptation rules).

## 2. Login (once)

```
agent-browser --session <SESSION> --args "--use-fake-ui-for-media-stream,--use-fake-device-for-media-stream,--autoplay-policy=no-user-gesture-required" open "<FRONTEND_URL>/login"
agent-browser --session <SESSION> wait --load networkidle
agent-browser --session <SESSION> snapshot -i
```

UI labels may be Ukrainian/Russian: the first `textbox` is email, the second is password.
Fill by @eN refs from YOUR snapshot (refs differ per session):

```
agent-browser --session <SESSION> fill @eN "<EMAIL>"
agent-browser --session <SESSION> fill @eM "<PASSWORD>"
agent-browser --session <SESSION> click @eK
agent-browser --session <SESSION> wait --url "**/dashboard"
agent-browser --session <SESSION> wait --load networkidle
```

Stay on /dashboard for the whole run (scripts run fetch from page context). Auth rides the
browser's httpOnly session cookie automatically — there is no separate token step. A
`"status":"auth"` / `NO_SESSION` result means the session lapsed: redo login (step 2) and
re-run the same eval.

## 4. Per-call loop

For each scenario in `<SCENARIOS>`, in order:

### 4a. Scripted block — one batched eval runs the whole call

1. With the **Write tool**, write `<RUN_DIR>/args-<SESSION>.json`:

```json
{
  "gatewayUrl": "<GATEWAY_URL>",
  "scenario": { "callType": "<callType>", "difficulty": <difficulty>, "language": "en" },
  "persona": { "name": "Alex Morgan", "title": "VP of Sales", "company": "Prospect Corp", "personality": "skeptical" },
  "sellerLines": ["<scripted line 1>", "... <SCRIPTED_TURNS> lines from the persona file for this callType>"],
  "pacingMs": 2500,
  "tts": { "enabled": true, "maxProbesPerReply": 2, "voice": "nova" }
}
```

(No `token` field — the script relies on the browser's httpOnly session cookie.)

2. Pack args + script into one eval payload:

```
python3 .agents/skills/train-eval/scripts/pack-eval.py <RUN_DIR>/args-<SESSION>.json .agents/skills/train-eval/scripts/run-call.js <RUN_DIR>/packed-<SESSION>.js
```

3. Run it (set the Bash tool timeout parameter to 300000 — a full call takes 1–3 min):

```
agent-browser --session <SESSION> eval --stdin < <RUN_DIR>/packed-<SESSION>.js
```

The result JSON contains `turns[]`, `tts[]`, `errors[]`, `finalWarmth`, `turnIndex`,
`history`, `status`. Turn 0 (`[CALL_CONNECTED]`) is sent automatically — do not include
it in `sellerLines`.

### 4b. Improvised block (only if `<IMPROV_TURNS>` > 0)

Read the transcript from 4a, write `<IMPROV_TURNS>` seller lines yourself following the
persona's Adaptation rules, then repeat steps 1–3 with:

- `"sellerLines"`: your improvised lines,
- `"resume"`: `{ "history": <history from 4a>, "warmth": <finalWarmth from 4a>, "turnIndex": <turnIndex from 4a> }`.

### 4c. Record results

Append to `<OUT>` (read the file, then Write it back with new lines appended — single-line
JSON per record, never hand-write escapes):

- per turn: `{"type":"turn","scenario":"<callType>x<difficulty>","turnIndex":N,"seller":"...","prospect":"...","warmthDelta":0,"warmth":5.0,"ms":1234,"model":"...","deviation":null}`
  (`deviation` = short note when you rephrased a scripted line, else null)
- per TTS probe: `{"type":"tts","scenario":"<callType>x<difficulty>","turnIndex":N,"sentence":1,"chars":57,"status":200,"contentType":"audio/mpeg","ttfbMs":900,"totalMs":1100,"bytes":50000}`
  (copy `anomaly:true` through when present)
- per error from `errors[]`: `{"type":"error","stage":"chat"|"tts",...}` with the full result
- after the call: `{"type":"call-done","scenario":"<callType>x<difficulty>","turns":N,"finalWarmth":X}`

### 4d. Error handling

`run-call.js` already handles pacing, 429 backoff, and one retry internally. You only
react to its final `status`:

- `"auth"` → redo step 2 login, then resume the call via `"resume"` with the returned
  `history`/`finalWarmth`/`turnIndex` (the script picks up the refreshed token itself).
- `"demo-limit"` → append the error line, STOP the whole run, report in your summary.
- `"aborted"` → append the error line, move to the next scenario.

## 5. Finish

Append a final line: `{"type":"done","calls":N,"turns":N,"ttsProbes":N,"errors":N}`.
Then:

```
agent-browser --session <SESSION> close
```

Reply with a 5-line summary: calls run, turns, TTS probe count, error count, anything
unusual. Do NOT write a report — the orchestrator judges transcripts and writes it.
