# Operations — live procedures for the voice stack

> Part of the [Service Quality Strategy](README.md). Everything here touches a **running
> environment**. Architecture and env-var semantics are owned by the root `CLAUDE.md` and
> `gateway/src/config.ts`; this file holds only the procedures.

---

## 1. Environments and access

| | Production | Staging |
|---|---|---|
| App | https://neurobound.tech | https://staging.neurobound.tech (HTTP basic auth) |
| API | https://api.neurobound.tech | port 3002 on the same host |
| Gateway process | `pm2` `gateway` | `pm2` `gateway-staging` |
| Deploy | automatic on merge to `main` (`deploy.yml`) | manual `workflow_dispatch` on `deploy-staging.yml` (inputs: `branch`, `reset`) |
| TTS engine | `AI_TTS_PROVIDER=cartesia` | `AI_TTS_PROVIDER=cartesia` |

**Deploys apply migrations.** `bun scripts/migrate.ts` runs on the server *before* the build, so a
failing migration aborts the deploy with the previous release still serving. Never edit an applied
migration — the runner checksums them and refuses.

**Direct SQL.** There is no hosted SQL editor; both databases are localhost-only on the app server.

```bash
ssh deploy@135.181.207.204
set -a; source ~/.pg-prod.env; set +a; psql "$PROD_DATABASE_URL"
# staging:  source ~/.seed-staging.env  →  psql "$STAGING_DATABASE_URL"
```

### Staging is single-tenant for branches

One branch at a time. **Switching between branches with divergent migrations needs `-f reset=true`**,
which drops the staging schema and reseeds from prod, wiping whatever the previous branch's data was.
`migrate.ts` refuses otherwise: it finds applied migrations whose files are absent from the new
checkout. **Coordinate before taking staging.**

### Verify what an environment is actually running

```bash
curl -fsS https://api.neurobound.tech/health
```

Read `promptsVersion`, `promptsSource` and `lastPromptLoad`. **`promptsSource: "bundled"` means the
environment is not running the prompts you think it is** — the deployed artifact was rejected and the
gateway fell back to the `baseline.json` compiled into the build; `lastPromptLoad.errors` says why.
The [`R8` divergence](roadmap.md#r8-in-detail--closed-and-what-it-got-wrong) that caused this was
**resolved on 2026-08-04**, so a release can land again — but an environment stays `bundled` until one
is actually deployed to it. Check the field rather than assuming either way.

Reload prompts after an artifact lands: `pm2 sendSignal SIGHUP gateway` — a signal, not a route.

---

## 2. TTS engine configuration

The engine is **config, not code**: it turns on when the gateway `.env` sets `AI_TTS_PROVIDER=cartesia`
plus a key and voice UUIDs.

```
AI_TTS_PROVIDER=cartesia
AI_CARTESIA_API_KEY=<key>
AI_CARTESIA_VOICE_ID=<default UUID>
AI_CARTESIA_VOICE_ID_FEMALE=<female UUID>
AI_CARTESIA_VOICE_ID_MALE=<male UUID>
# optional per-language overrides: _FEMALE_EN/_DE/_RU/_UK, _MALE_EN/_DE/_RU/_UK
AI_CARTESIA_UNSUPPORTED_PERSONAS=female:ru,female:uk
# fallback: AI_TTS_FALLBACK_PROVIDER=openai — an OpenAI key must be resolvable
```

Reload with `pm2 reload gateway --update-env` (or `gateway-staging`).

**Voice resolution order:** `AI_CARTESIA_VOICE_ID_<GENDER>_<LANG>` → `AI_CARTESIA_VOICE_ID_<GENDER>` →
`AI_CARTESIA_VOICE_ID`. Consulted **only** for personas *not* listed in
`AI_CARTESIA_UNSUPPORTED_PERSONAS`.

### 2.1 The three credential slots are independent — do not consolidate them

Verified on production 2026-08-05. One tenant (`Platform`) holds every credential; every other tenant
falls back to it, so these three rows serve the whole platform:

| Row | Capability | What breaks if it is removed |
|---|---|---|
| `cartesia` | `speech` (HD) | HD voices; calls fall back to Standard — degraded, not broken |
| `openai` | **`transcription`, `research`, `realtime`, and the TTS fallback** | STT, research, and **every ru/uk female reply** |
| `openai-compatible` | `text` — Train chat, Generate, sequences, campaign chat, coach | all text generation |

> ⚠️ **Removing the `openai` row is the dangerous one, and the damage is not obvious from the Keys
> modal**, where the three rows look like three interchangeable options. It is the only row that is
> load-bearing for a path with **no further fallback**: `female:ru` and `female:uk` never attempt
> Cartesia at all (see the warning above), so the Standard engine is not their backup — it is their
> only engine. They would fail **100 % of the time, not intermittently**, and STT and research would go
> with them.
>
> The tempting mistake is "Train and Generate both run through OpenRouter now, so why keep a second
> OpenAI key". Because `text` is the *only* capability OpenRouter serves here: research needs the
> OpenAI Responses API `web_search_preview` tool, and STT/Realtime are OpenAI-only.
>
> Note also that `usage_events.ai_provider` records the **adapter** id, not the endpoint — an
> `openai-compatible` row reads identically whether its `base_url` is `api.openai.com` or
> `openrouter.ai`. To see which endpoint actually served a period, read `cost_usd`: only OpenRouter
> reports a price. See [§7.5](measurements.md#75-m2--cached-and-reasoning-tokens-measured-2026-08-05).

### 2.2 Train has its own text credential — setting it up

Since [`E13`](roadmap.md#e13--train-has-no-provider-of-its-own-so-a-generate-experiment-silently-re-engines-live-calls)
there is a **fourth slot**, `openai-compatible-train`, so a model bake-off aimed at email generation can
no longer move the live call simulator. It is a second credential on the *same* Compatible adapter, not
a second vendor.

**An empty slot changes nothing.** With no Train credential, Train inherits the shared
`openai-compatible` one exactly as before — the badge in the Keys modal reads `inherited`, and
`usage_events.metadata.credentialSlot` reads `shared`.

#### Production — admin panel

1. Super-admin → the tenant (in practice `Platform`) → **AI Configuration**.
2. In the **Train — call simulator** group, set the endpoint and paste the key. Encrypted at rest like
   every other credential; the save path verifies the key against the provider before storing it.
3. **In the same window, make `AI_TRAIN_MODEL` match the endpoint.** The two live apart — a database
   row and a gateway env var — and a mismatch is an HTTP 400 on *every* Train turn:

   | Train endpoint | `AI_TRAIN_MODEL` |
   |---|---|
   | `https://openrouter.ai/api/v1` | `openai/gpt-5.6-luna` (vendor-prefixed) |
   | `https://api.openai.com/v1` | `gpt-5.6-luna` (bare) |

   The gateway logs an `error` line naming the exact fix on the first turn after a mismatch — grep
   `AI_TRAIN_MODEL` in `pm2 logs gateway`.
4. Verify: run one Train turn, then

   ```sql
   select ai_model, cost_usd, metadata->>'credentialSlot' as slot
   from usage_events
   where feature = 'train' and event_type = 'call_turn'
   order by created_at desc limit 1;
   ```

   `slot` must read `train`. On a direct-OpenAI endpoint `cost_usd` is **NULL by design** — only
   OpenRouter reports a price, so Train spend stops being tracked when it leaves the aggregator.

#### Staging — two paths, and the premise is not what it looks like

Checked 2026-08-05: staging's `AI_OPENAI_API_KEY` and `AI_CARTESIA_API_KEY` do live in
`/home/deploy/sdr_rp-staging/gateway/.env` — **but the Compatible key does not**. It is a database row
on staging's own `Platform` tenant. So "staging keys are only in `.env`" is half true, and both paths
work:

- **Admin panel** — same as production, on `staging.neurobound.tech`. Encrypted with **staging's**
  `ENCRYPTION_KEY`.
- **Env** — add to `/home/deploy/sdr_rp-staging/gateway/.env`, then
  `pm2 reload gateway-staging --update-env`:

  ```
  AI_TRAIN_COMPATIBLE_BASE_URL=https://api.openai.com/v1
  AI_TRAIN_COMPATIBLE_API_KEY=sk-...
  ```

  **Both are required** — a key without an endpoint resolves to nothing and Train silently keeps
  inheriting. This path is the shared *platform* fallback, so it only reaches a tenant carrying
  `settings.features.usePlatformAiKey`.

> ⚠️ **Prefer env on staging.** A `-f reset=true` staging deploy drops the schema and reseeds from
> prod, so database-stored keys do not survive it. Worse, reseeded rows carry **prod-encrypted** keys:
> if staging runs a different `ENCRYPTION_KEY` they fail to decrypt **silently** — `credentials.ts`
> logs a warning, returns null, and the request falls through to "no credential configured". If Train
> stops working right after a reset, that is the first thing to check.

### 2.3 Streaming STT — setting it up

Since [`C6a`](roadmap.md#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio) there is a **fifth
slot**, `deepgram`, and a browser→gateway audio uplink at `GET /ai/transcribe/stream`. It carries **no
endpoint** — `AI_DEEPGRAM_BASE_URL` / `AI_DEEPGRAM_WS_URL` own that, like Cartesia — so rotating the
key never restates it.

**One switch, and it covers the whole service.** With it off the route refuses the upgrade, the
client stops trying for the rest of the session, and the Train turn keeps today's MediaRecorder →
`POST /ai/transcribe` path unchanged:

| Switch | Where | Default | Effect |
|---|---|---|---|
| `AI_STT_STREAMING_ENABLED` | gateway env | `false` | `true` streams for **every** tenant |
| `settings.features.streamingStt` | tenant row | unset | opt-**out** only: `false` pins that tenant to the batch path |

It shipped the other way round — an opt-in per tenant, while `C6a` was unproven. On 2026-08-11 that
was inverted: the flag had reached one prod tenant of four, it is SQL-only with no UI, and nothing
about the uplink is tenant-specific, so an opt-in default meant every new tenant landing silently on
the slow path. A tenant with no Deepgram credential of its own and no `usePlatformAiKey` still falls
back to the batch path per turn — that is the designed failure, not a gate.

Selecting the provider is separate again: `AI_TRANSCRIPTION_PROVIDER=deepgram` moves **both** the
streaming and the batch route. That is deliberate — one provider per capability is what keeps
"which source served this turn" answerable — but it means the prerecorded path changes vendor at the
same moment, so do not flip it without a key in place.

#### Code-switching: `AI_DEEPGRAM_MULTILINGUAL`

Reps speaking Russian or German still say "cold outreach" and "discovery call" in English, and the
connect URL takes **one** language value — so with this off, that jargon is decoded by a
single-language model. Prod on 2026-08-18 returned "Amazon" and "Sales team" correctly from a Russian
call and mangled "Cold outreach" in the same breath: a household proper noun survives a language
mismatch, jargon does not.

It is env-only, so trying it costs a reload rather than a deploy:

```bash
# staging; use gateway + ~/sdr_rp on prod
ssh deploy@135.181.207.204
sed -i 's/^AI_DEEPGRAM_MULTILINGUAL=.*/AI_DEEPGRAM_MULTILINGUAL=true/' ~/sdr_rp-staging/gateway/.env \
  || echo 'AI_DEEPGRAM_MULTILINGUAL=true' >> ~/sdr_rp-staging/gateway/.env
pm2 reload gateway-staging --update-env
```

**Judge it on both axes, not one.** `language=multi` *replaces* the call language rather than joining
it, and whether Deepgram's Keyterm Prompting still applies under `multi` is not something we control or
can read from the API — so a run that fixes the jargon must also be checked against the persona name
and company. If keyterms stop biasing, the two levers are in tension and the trade has to be chosen
deliberately. The other lever is `services/train/stt-keyterms.ts`, a static English sales vocabulary
appended behind the call's own terms; it needs no env change and helps whichever language value is in
force.

#### Either environment

1. Super-admin → the tenant (in practice `Platform`) → **AI Configuration** → the **Deepgram —
   streaming speech-to-text** group → paste the key. Encrypted at rest; the save path verifies it
   against Deepgram's project list before storing (spends no transcription minutes).
   *Or* set `AI_DEEPGRAM_API_KEY` in the gateway env — the shared platform fallback, so it reaches
   only tenants carrying `settings.features.usePlatformAiKey`.
2. Set `AI_TRANSCRIPTION_PROVIDER=deepgram` and `AI_STT_STREAMING_ENABLED=true`, then restart
   (`pm2 reload gateway-staging --update-env`, or `gateway` on prod).
3. Nothing per tenant. Step 2 is the whole switch. Only if one tenant must stay on the batch path —
   no Deepgram credential of its own, or a deliberate hold-back — write the opt-out. There is no UI
   for it, and it does **not** survive a `reset=true` staging deploy (the reseed restores `tenants`
   from prod, and only `usePlatformAiKey` is re-applied):

   ```sql
   update tenants
   set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{features,streamingStt}', 'false'::jsonb, true)
   where id = '<tenant>';
   ```

   Tenants are cached in the gateway for 45 s, so allow a minute before the first call.
4. Verify: run one Train turn, then

   ```sql
   select ai_model,
          metadata->>'sttSource'          as source,
          metadata->>'durationSeconds'    as dur_s,
          metadata->>'firstFinalMs'       as first_final_ms,
          metadata->>'speechFinalLagMs'   as speech_final_lag_ms,
          metadata->>'speechFinalCount'   as would_be_cuts,
          metadata->>'speechAfterFinalMs' as speech_after_cut_ms
   from usage_events
   where feature = 'train' and event_type = 'transcription'
   order by created_at desc limit 5;
   ```

   `source` must read `deepgram-stream`. A `batch` row **paired with** a `deepgram-stream` row of the
   same size is the tell that the socket produced nothing and the turn fell back — the turn survived,
   but it was transcribed and paid for twice. A `batch` row on its own means a switch is off.

   `first_final_ms` is session start → first settled segment; a null there means the provider returned
   nothing usable for the entire turn. It is not a latency — most of it is the rep still talking.
   `speech_final_lag_ms` is the real end-of-speech → transcript figure, corrected against the
   provider's audio timeline, and what `P2-C6c` is tested against (≤ 400 ms). Readings under ~100 ms
   are noise: the first timeslice carries audio recorded before the gateway received it.

   `first_word_audio_ms` is how much audio preceded the first transcribed *word* — the lead-in the
   capture had. It comes from Deepgram's word timings, deliberately not the segment's own start, which
   is 0 for the first segment of every session and therefore measures nothing. Near zero means
   recording began after the rep was already speaking; on a turn where the rep waits for silence it
   reads 1.8–2.7 s. `interim_count`, `interim_first_ms` and `interim_max_gap_ms` describe how the live
   transcript *arrived* — a low count with long gaps is the provider pacing the stream, which no
   client-side work can smooth.

   `would_be_cuts` and `speech_after_cut_ms` are `C6c` **shadow** data — nothing acts on them. A count
   above 1, or a large `speech_after_cut_ms`, means provider endpointing declared the rep finished
   while they were still talking, so that turn would be cut mid-sentence once `C6b` puts endpointing
   in charge. This is the only way the false-cut rate can be observed before `C6b` ships: the 1200 ms
   client detector still ends every turn today, so `endpointing` decides nothing and talking measures
   the detector being replaced rather than its replacement. The false-cut rate over a window is

   ```sql
   select count(*)                                                      as turns,
          count(*) filter (where (metadata->>'speechFinalCount')::int > 1) as would_be_cut,
          percentile_cont(0.5) within group (order by (metadata->>'speechAfterFinalMs')::int) as p50_after_ms
   from usage_events
   where event_type = 'transcription'
     and metadata->>'sttSource' = 'deepgram-stream'
     and created_at > now() - interval '7 days';
   ```

> ⚠️ **The same staging reset warning as §2.2 applies**: a `-f reset=true` deploy drops the schema and
> reseeds from prod, so a DB-stored Deepgram key does not survive it and a reseeded prod-encrypted row
> fails to decrypt **silently**. On staging, prefer the env path.

#### Tuning it (`C6c`)

Everything the sweep needs is configuration, so a round is an env edit plus `pm2 reload` — no deploy.

| Variable | What it does |
|---|---|
| `AI_DEEPGRAM_ENDPOINTING_MS` | trailing silence before a segment is final. **300 is too aggressive**: on 16 prod turns it declared the turn over while 39 % of the speech was still to come. Sweep 300 → 700 → 1000, reading `would_be_cuts` after each round |
| `AI_DEEPGRAM_UTTERANCE_END_MS` | word-timing backstop for rooms where the audio VAD hears no silence. Floor 1000 ms; needs `interim_results`, which the client always sends |
| `AI_DEEPGRAM_MULTILINGUAL` | `true` sends `language=multi` instead of the call language, for reps who reach for English words mid-German. Off by default: it swaps the per-language models for a general one, and that trade is unmeasured |

Keyterms need no configuration — the persona's name, title and company and the campaign's product
name are sent as repeated `keyterm` parameters on every call, bounded at 50 terms of 80 characters so
a malformed client cannot cross Deepgram's 500-token limit and fail the turn.

**No Caddy change is needed.** `reverse_proxy` passes WebSocket upgrades through unmodified, and the
uplink runs on the gateway's existing port — there is no second listener and no new route to add.

**Working without an account.** `bun gateway/scripts/deepgram-stub.ts` serves the real frame shapes on
`ws://127.0.0.1:3098/v1/listen`; point `AI_DEEPGRAM_WS_URL` at it to exercise the whole chain locally.
It does not transcribe — it replays a canned line — so it proves transport, not accuracy. It does
check one thing the real API only signals by returning nothing: whether the first binary frame opens
with the WebM EBML header. `[stub] FAIL: first chunk has no EBML header` means the client dropped
chunk 0, and every transcript for that turn will be empty against the real endpoint.

> ⚠️ **`AI_CARTESIA_UNSUPPORTED_PERSONAS` is required, not optional.** Cartesia ships no female Russian
> or Ukrainian voice. Without the declaration, the global `AI_CARTESIA_VOICE_ID` silently substitutes a
> wrong-language, wrong-gender HD voice for those personas. Declared, they route to the Standard engine
> *before* the HD attempt and are tagged `noHdVoice` rather than `fellBack`, so a permanent capability
> gap never looks like an outage. Drop a pair from the list once its voice exists (see
> [`A6`](roadmap.md#a6--nohdvoice-personas-pay-6951008-ms)).

> ⚠️ **Never paste a credential with surrounding whitespace.** A trailing space makes the HTTP header
> value illegal and used to take the engine down silently for 51 minutes
> ([the `E8` outage](measurements.md#91-the-e8-outage-bounded-exactly-m6-2026-08-01)). The admin Keys
> path now trims and verifies keys before storing them, and provider error bodies are redacted before
> logging — but paste carefully anyway.

**Per-tenant keys** are set by a super-admin in the admin **AI Configuration** modal ("Cartesia (HD
audio)" row). Tenants without their own key use the platform key via the `usePlatformAiKey` toggle.

### Health check after any engine change

`usage_events` rows of type `tts_generated` carry the engine actually used plus `fellBack` /
`noHdVoice` flags. A tenant showing sustained `fellBack` raises an amber badge on the tenants row and a
warning in the Keys modal at ≥ 5 consecutive fallbacks — that is a real signal, not noise.

---

## 3. Regenerating the opener and filler asset packs

Both packs are static audio the gateway serves (`GET /ai/opener`, `GET /ai/filler`), generated once per
engine and committed. **Regenerate whenever a voice UUID changes**, or the fillers and the live reply
will not match in timbre.

```bash
# ENGINE labels the output folder and MUST match the target gateway's AI_TTS_PROVIDER.
# FORCE=1 overwrites existing clips.
ENGINE=cartesia FORCE=1 node .agents/skills/train-eval/scripts/generate-assets.mjs
# The OpenAI pack needs an AI_TTS_PROVIDER=openai gateway (flip staging temporarily, or target prod).
ENGINE=openai node .agents/skills/train-eval/scripts/generate-assets.mjs
```

Writes `gateway/assets/{openers,fillers}/<engine>/<lang>/<gender>/…`. The script logs in as the test
user with cookie auth and POSTs `/ai/tts`, so it routes through whatever engine the target gateway runs.

- Run **once per engine** so both `cartesia/` and `openai/` folders exist, then **commit the mp3s**.
- Unsupported personas render on the Standard engine but land in the `cartesia/` folder anyway — correct
  for the engine-folder scheme, since the route picks the folder by *active* engine, not by who
  synthesized the clip.
- Opener lines live in `frontend/src/features/train/openers.ts` (source of truth) and are duplicated in
  the generator — **keep them identical** or the spoken opener will not match the on-screen bubble.
- Spot-check for clipped clips (any `.mp3` under ~6 KB / ~0.4 s). Re-generation is cache-identical, so
  fix by using a fuller phrase, not by re-running.
- After committing: redeploy, then listen to one call per (language × gender) cell for a natural first
  line, warmth-reactive fillers (cold vs warm should audibly differ), and **no timbre jump** between
  filler and reply.

---

## 4. HD audio channel caps

Since Phase E the engine is chosen once at call start and pinned; calls past the cap run on the Standard
engine instead of failing. **Sizing is about peak simultaneous calls, not monthly minutes.**

- Platform default: `AI_HD_AUDIO_DEFAULT_CONCURRENCY` in the gateway env.
- Per tenant: super-admin → Tenants → **Edit** → **HD audio channels**. Empty = platform default. Set it
  *below* the account's real limit when several tenants share one Cartesia account.
- Related, all defaulted: `AI_HD_CHANNEL_TTL_MS` (90 000), `AI_IDLE_NUDGE_MS` (45 000),
  `AI_IDLE_HANGUP_MS` (90 000). The hangup deadline equals the channel TTL by design — the client
  releases the channel just as the server would have reclaimed it. `0` disables the nudge or the hangup.

> ⚠️ **The cap in production is currently wrong.** It resolves to 15 — the Cartesia *Scale* tier figure —
> while the key in use is free-tier. Admission control therefore hands HD to calls the provider will
> refuse. See [`E11`](roadmap.md#e11--the-hd-concurrency-cap-is-15-regardless-of-tier); the fix is this
> one variable, once the account tier is confirmed.

**Sanity check after a smoke call:** `usage_events` rows of type `call_started` carry
`metadata.audioTier` (`hd`/`standard`) and `metadata.hdChannelsInUse`. A tenant whose calls drift to
`standard` needs a bigger cap or a bigger account — not a bug report.

**To exercise overflow deliberately:** set a tenant's cap to `2` and run three simultaneous calls. The
third must speak in the Standard voice while the first two stay HD and **neither switches mid-call**.
Setting the cap to `0` pins every call to Standard, which is the deterministic way to test the branch.

---

## 5. Per-language latency pull

`language` has been tagged on both `transcription` and `call_turn` usage rows since 2026-07-29. **This
query has never been run on production** — see the backlog entry in
[roadmap.md](roadmap.md#longer-horizon-backlog).

**Step 1 — generate data.** In Train, run ~3 rep turns in each of `en`, `de`, `ru`, `uk` (any
persona/gender; a normal-length sentence per turn).

**Step 2 — query** (prod psql over SSH, §1):

```sql
select
  metadata->>'language'                                                              as lang,
  event_type,
  count(*)                                                                           as n,
  round(avg((metadata->>'sttMs')::numeric))                                          as avg_stt_ms,
  round(percentile_cont(0.5) within group (order by (metadata->>'sttMs')::numeric))  as p50_stt_ms,
  round(avg((metadata->>'llmTtfbMs')::numeric))                                      as avg_ttfb_ms,
  round(avg((metadata->>'llmTotalMs')::numeric))                                     as avg_llm_ms
from usage_events
where feature = 'train'
  and event_type in ('transcription','call_turn')
  and created_at > now() - interval '1 hour'   -- widen if the test run was earlier
group by 1, 2
order by 2, 1;
```

**Step 3 — read it.** Compare `en` against `de`/`ru`/`uk`. The 2026-07-29 staging impression was that
the gap sits in **STT**, with the LLM a smaller secondary term; the
[STT cost model](measurements.md#31-cost-model--measured-2026-08-01-m1) now supplies the mechanism. If
confirmed, the fix is [`C6`](roadmap.md#c6--stt-costs-08-s-flat-plus-27-ms-per-second-of-audio) — cap
chat `maxTokens` only if `avg_llm_ms` turns out to be the driver.

---

## 6. Live acceptance still owed

Code that is merged and running but whose live verification was deferred. Each needs a real
environment, and several need a human with ears.

| What | Steps | Test ID |
|---|---|---|
| **Phase C streaming TTS** (currently dark by decision — see [`F2·hold`](roadmap.md#decisions-already-made)) | Set `settings.features.streamingTts: true` on a test tenant. TTFB probe en/de/ru/uk; check `transport: 'ws'` in usage. Cross-browser: Chrome + Safari incl. iOS — PCM playback, no gaps/clicks at chunk boundaries, opener → filler → reply handover, `isPlaying`-gated barge-in arming. Barge-in mid-reply → audio stops instantly, gateway logs the Cartesia `cancel` frame, usage carries `clientAborted`. Fault injection: bad key → Standard fallback (`fellBack`, `audio/mpeg`); kill the WS mid-utterance → the next sentence reconnects | `P3-F2` |
| **HD channel overflow** | Cap `= 2`, drive 3 concurrent calls: call 3 Standard, calls 1–2 stay HD, none switches mid-call. Check `audioTier` + `hdChannelsInUse` in `call_started` usage | `P3-E1` |
| **Engine pin is server-authoritative** | `/ai/tts` with a forged `engine: 'cartesia'` on a Standard-pinned session → usage must still show the pinned provider | `P3-E2` |
| **Channel leak / TTL reclaim** | Kill a tab mid-call → the channel is counted free within ~90 s **and the draft is still resumable** (status is deliberately never rewritten) | `P3-E3` |
| **Idle lifecycle by ear, en/de/ru/uk** | Stop speaking → check-in at ~45 s in the prospect's voice on the pinned engine → sign-off + `completed` + channel released at ~90 s. Confirm the ru/uk lines sound right for **both** prospect genders | `P3-E4` |
| **Standard-pinned asset packs** | A Standard-pinned call must play Standard-voiced opener *and* fillers — no timbre jump into the live reply | `P3-E1` |
| **Clean latency run, fillers off** (once [`C1e`](roadmap.md#c1e--the-filler-has-no-off-switch-so-no-clean-latency-figure-exists) ships) | Set `settings.features.trainFillers: false` on a test tenant — same mechanism as `streamingTts` above, so no restart and no redeploy. Run n ≥ 10 voice-to-voice turns and record the dead air **without** the filler masking it, then flip it back on and record the same turns for comparison. This is the only way to get a real "before" for `C1c`. **Do not run it on `AI_TEXT_PROVIDER=mock`** — that removes the LLM term, which is the largest one | `P3-E2E` |
| **TTS naturalness audition** | Blind, ≥ 2 raters, per language × difficulty, target ≥ 4/5 with no language regression. **Never run** — the engine shipped on latency evidence alone | `P15-TTS` |
| **Cross-browser audio smoke** | Safari and speakers-not-headphones for echo/barge-in; only Chrome headless has been exercised | `P1-A0c`, `P2-C1b` |

> **Known limitation, accepted:** in `walkie` mode `isRecording` stays true until a second tap, so an
> abandoned walkie tab never nudges or hangs up and holds its HD channel. The default mode is `auto`;
> this is pinned by a test rather than fixed.

---

## 7. Deploy-side notes

- If the Caddy config ever gains a custom `encode` matcher, it **must exclude `audio/*`** (the defaults
  are safe).
- `/fillers/*` and other static asset paths must be served by a scoped `file_server` block, not the SPA
  `try_files` fallback — otherwise an unknown asset path returns `index.html` with a 200 instead of a
  404, which is how a missing filler once looked like a working one.
- `AUTH_COOKIE_PREFIX` **must differ per environment** (`nb` / `nb-staging`); both are scoped to
  `.neurobound.tech`, so a shared prefix means a staging login overwrites the prod session.

---

## 8. A/B switches (`E15`)

Step 1 of [`E15`](roadmap.md#e15--ab-switches-for-jev-and-the-filler-bank-pinned-per-call) is built:
each experiment is `"on"` or `"off"` per tenant, pinned on the call at `POST /ai/call-session/start`
and stamped on that call's usage rows. The only experiment so far is `fillers` (default `on`).
**Super Admin → Tenants → "Fillers (A/B)"** flips it per tenant (2026-10-23); the switch sends the
full merged settings, because `PATCH /tenants/:id` replaces the settings JSON wholesale — never call
that route by hand with a partial `settings`. SQL does the same thing:

```sql
-- Switch the filler bank off for one tenant (use "on" to switch it back).
UPDATE tenants
   SET settings = jsonb_set(settings, '{experiments}',
                            coalesce(settings->'experiments', '{}'::jsonb) || '{"fillers": "off"}'::jsonb)
 WHERE slug = '<tenant-slug>';
```

- **It applies to the next call, not the current one**, and only once the gateway's tenant cache has
  expired (45 s). A call keeps the arm it started with.
- Anything but exactly `"on"` or `"off"` — `false`, `0.5`, `"OFF"` — runs the default arm. A share of
  calls (A/B on real traffic) is step 2 and is not built.
- `settings - 'experiments'` returns the tenant to every default.

**Reading the result.** Every call writes one `call_started` row carrying `metadata.arms` and
`metadata.callSessionId`; its turns, hints and completion carry the same two fields.

```sql
-- Calls and spoken turns per filler arm, last 7 days.
SELECT metadata->'arms'->>'fillers'                                      AS fillers,
       count(*) FILTER (WHERE event_type = 'call_started')                AS calls,
       count(*) FILTER (WHERE event_type = 'call_turn'
                          AND metadata->>'kind' IS NULL
                          AND metadata ? 'turnIndex')                    AS turns
  FROM usage_events
 WHERE feature = 'train'
   AND created_at > now() - interval '7 days'
   AND metadata ? 'arms'
 GROUP BY 1;
```

Rows written before `E15`, or by a client that sent no `callSessionId`, carry no `arms` and drop out
of the `metadata ? 'arms'` filter — count them separately rather than assuming a default.
