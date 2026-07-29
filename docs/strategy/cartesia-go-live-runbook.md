# Cartesia TTS — Go-Live Runbook (operator steps)

**Purpose:** the manual / live steps to take Cartesia from "Phase B + B+ code merged" to "running in
production", after the code was implemented on `research/cartesia-tts-migration`.
**Context:** [Phase B + B+ handoff](cartesia-phase-b-handoff-2026-07-28.md) ·
[migration plan](cartesia-migration-plan-2026-07-24.md) (§5 Phase B/B+, §8 acceptance).

## Already done (no action needed)
- Phase B + B+ **code** (per-tenant creds, OpenAI fallback, gender/language voice map, widened voice enum,
  filler gender axis) — branch `research/cartesia-tts-migration`, pushed to origin.
- Migration `0044_cartesia_provider_credentials.sql` **applied to staging** automatically by the deploy
  (staging runs `supabase db push` on every deploy; prod does **not** — see Step 6).
- Branch deployed to staging; health OK.

## What is NOT done yet (this runbook)
Enabling Cartesia in an environment is **config, not code**: the engine only turns on when the gateway `.env`
sets `AI_TTS_PROVIDER=cartesia` + a key + voice UUIDs. Voice UUIDs are audition-gated, and the filler audio
must be regenerated for the chosen voices.

---

## Step 1 — Audition: choose voices, get their UUIDs
- Cartesia voice library: **play.cartesia.ai/voices** (needs a Cartesia account).
- Pick **one stable, realistic** voice per gender:
  - Female candidates: Skylar / Katie / Gemma. Male: Jameson / Carson / Archie.
  - Prefer native de/ru/uk where quality holds; otherwise a strong multilingual voice (verify pronunciation
    per language by ear).
- Copy each chosen voice's **voiceId (UUID)**.
- Quality bar (plan §8): blind naturalness ≥ 4/5, no language regression; `marin`/`cedar` (OpenAI Standard /
  fallback) clearly beat the old `nova`.

## Step 2 — Enable Cartesia on staging + fill the UUIDs
Edit the staging gateway env and reload:
```bash
ssh deploy@135.181.207.204
cd ~/sdr_rp-staging/gateway && nano .env
```
Set (exact names):
```
AI_TTS_PROVIDER=cartesia
AI_CARTESIA_API_KEY=<cartesia key>
AI_CARTESIA_VOICE_ID=<default UUID>
AI_CARTESIA_VOICE_ID_FEMALE=<female UUID>
AI_CARTESIA_VOICE_ID_MALE=<male UUID>
# optional per-language overrides: _FEMALE_EN/_DE/_RU/_UK, _MALE_EN/_DE/_RU/_UK
# fallback is already on (AI_TTS_FALLBACK_PROVIDER=openai) — make sure an OpenAI key is resolvable on staging
```
Reload: `pm2 reload gateway-staging --update-env` (or re-run the deploy-staging workflow).

Resolution precedence for the Cartesia voice: `AI_CARTESIA_VOICE_ID_<GENDER>_<LANG>` →
`AI_CARTESIA_VOICE_ID_<GENDER>` → `AI_CARTESIA_VOICE_ID`.

## Step 3 — Functional test on staging
Open https://staging.neurobound.tech (basic auth `user` / `neurobound123`) → Train:
- For each language (en/de/ru/uk) × gender (the setup screen now has a **Voice** = gender selector), start a
  call and listen; confirm the resolved voiceId + language in the gateway logs / usage events.
- **Fallback check:** temporarily set a bad `AI_CARTESIA_API_KEY` → the call should speak with the OpenAI
  voice (marin/cedar) and usage should carry `fellBack: true`. Restore the key afterwards.

## Step 4 — Regenerate the filler bank for the chosen voices
Until this is done, fillers are simply absent (calls skip them). To timbre-match the new voices:
```bash
cd gateway
# HD (Cartesia) fillers — via a running Cartesia-configured gateway:
FILLER_GATEWAY_URL=https://api-staging.neurobound.tech FILLER_GATEWAY_JWT=<jwt> \
  bun run generate-fillers -- --force
```
Writes `frontend/public/fillers/<lang>/<gender>/…`. **Commit the mp3s**, redeploy staging, and verify there is
no mid-reply timbre jump (filler → real reply).

## Step 5 — Go / No-Go
If the audition passes (≥ 4/5, no language regression) and fallback works, open a PR from
`research/cartesia-tts-migration` → `main` and merge.

## Step 6 — Production rollout (migration is manual here!)
Prod deploy ships **code only** — it does **not** apply migrations:
```bash
bunx supabase db push          # apply 0044 to the prod DB — REQUIRED, or the cartesia row insert is rejected
```
Then set the prod gateway env (`AI_TTS_PROVIDER=cartesia` + `AI_CARTESIA_API_KEY` Scale key + the same voice
UUIDs + a resolvable OpenAI fallback key), `pm2 reload gateway --update-env`, and run a smoke call.

Per-tenant Cartesia keys (optional) are set by a super-admin in the admin **AI Configuration** modal
("Cartesia (HD audio)" row); tenants without their own key use the platform key via the `usePlatformAiKey`
toggle — same as OpenAI.

---

## Deferred (not part of go-live)
Telephony 8 kHz μ-law profile, Polish, realtime gender voice, and Phase C (WS streaming) / D / E — see the
handoff's "Intentionally NOT in Phase B/B+" section.
