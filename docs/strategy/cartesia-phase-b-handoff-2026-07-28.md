# Cartesia Migration — Phase B + B+ Handoff

**Date:** 2026-07-28 · **Branch:** `research/cartesia-tts-migration` · **Status:** **code done**
(gateway + frontend typecheck / lint / tests / build all green; `graphify update` done) · **live steps
gate merge** (audition + voice UUIDs, filler-audio regen, prod `db push`, de/ru/uk smoke — done separately)
**Plan:** [cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md) (§5 Phase B / B+, §9 checklist)
**Prior:** [cartesia-phase-a-handoff-2026-07-27.md](cartesia-phase-a-handoff-2026-07-27.md) (REST MP3 adapter + latency gate PASS)

---

## What shipped

**Phase B — production hardening of the REST path**, and **Phase B+ — voice identity** (the prerequisite of
Phase E). Cartesia is now a real per-tenant, multilingual, gender-aware TTS engine with an automatic OpenAI
safety net. **Zero frontend playback change:** `/ai/tts` still streams `audio/mpeg` (chunked), so
`useTtsQueue` / `MediaSource` / filler / barge-in / A4 cache are untouched. OpenAI path is regression-safe —
with `AI_TTS_PROVIDER=openai` the only intended visible change is the default voice (`marin` instead of `nova`).

### Phase B
- **Per-tenant Cartesia credentials.** Migration `0044` widens both CHECKs on
  `tenant_ai_provider_credentials` so a `cartesia` row (`base_url IS NULL`) is accepted; admin Keys UI gains a
  **"Cartesia (HD audio)"** row; the credential resolver was already provider-generic (Phase A) — Cartesia
  reuses the **same platform-key fallback** as OpenAI (`usePlatformAiKey` toggle: own tenant row → platform
  tenant row → env). `getTenantAiKeyStatus` now reports the `cartesia` source badge.
- **OpenAI fallback.** On **any** Cartesia `AiProviderError`, `synthesizeSpeech` re-synthesizes the same
  voice-neutral text on `AI_TTS_FALLBACK_PROVIDER` (default `openai`) with the gender-matched Standard voice —
  no cross-provider data leak, its own cache key, and usage attributes the engine actually used (`fellBack`).
  A no-op when the fallback provider equals the active one.
- **Per-call language.** `/ai/tts` takes `language`; it flows through `AiSpeechOptions.language` into the
  Cartesia `/tts/bytes` body (falls back to `AI_CARTESIA_LANGUAGE`). de/ru/uk are wired end-to-end.
- **Persona→voiceId map (A2).** New `services/ai/tts-voices.ts` resolves the concrete voice **server-side**
  from `{ gender, language }`.

### Phase B+
- **Widened voice contract.** `AiSpeechOptions` gains `voice`/`voiceId`/`language`; `TtsVoice` widened
  additively to the current `gpt-4o-mini-tts` set incl. `marin`/`cedar` (`contracts.ts`, `/ai/tts` zod,
  frontend `types`). `AI_TTS_MODEL` pinned to `gpt-4o-mini-tts-2025-12-15`.
- **Prospect gender field.** `persona.gender` (`'female'|'male'`) — a setup selector (+ i18n en/de/ru/uk),
  the session persona JSON, and the chat persona schema.
- **Dual-engine gender voice map.** OpenAI → `AI_TTS_VOICE_FEMALE`/`_MALE` (`marin`/`cedar`); Cartesia → a
  layered env map (see below), matched so a Standard fallback changes only quality, not the person.
- **Filler bank gained a gender axis.** `public/fillers/<lang>/<gender>/<cell>-<n>.mp3`; `fillerCell()` +
  `useFillerAudio.ts` request that path (graceful skip while absent), `generate-fillers.ts` iterates gender ×
  the active engine's voice.

## Files touched

| Area | File | Change |
|---|---|---|
| Contract | `gateway/src/services/ai/contracts.ts` | `TtsVoice` type; `AiSpeechOptions` += `voiceId?`, `language?`. |
| Voice map | `gateway/src/services/ai/tts-voices.ts` | **New.** `resolveOpenAiVoice(gender)`, `resolveCartesiaVoiceId(gender, language)`, `normalizeGender`. |
| Facade | `gateway/src/services/ai/ai-api.service.ts` | `synthesizeSpeech({personality,difficulty,gender,language,voice})` → primary via `synthOnProvider` + fallback; per-engine voice/voiceId + language-aware cache key. |
| Adapters | `adapters/cartesia.adapter.ts` · `adapters/openai.adapter.ts` | Cartesia uses `options.voiceId`/`options.language`; OpenAI casts the widened `voice`. |
| Config | `gateway/src/config.ts` | Pinned `AI_TTS_MODEL`; `AI_TTS_VOICE_FEMALE/MALE`; `AI_TTS_FALLBACK_PROVIDER`; layered `AI_CARTESIA_VOICE_ID_<GENDER>[_<LANG>]`. |
| Route | `gateway/src/routes/ai/tts.ts` · `routes/ai/chat.ts` | `/ai/tts` zod += `language`/`gender`/optional `voice` + usage metadata; chat persona += `gender`. |
| Creds/DB | `db/migrations/0004_cartesia_provider_credentials.sql` · `gateway/src/types/db.ts` · `routes/tenants/index.ts` · `services/tenant.service.ts` | Widened CHECKs; `cartesia` in the keys enum + status + the Kysely `AiCredentialProvider` union. |
| Usage type | `gateway/src/types/index.ts` | `UsageEventMetadata` += `gender`, `fellBack`. |
| Frontend | `types/index.ts` · `api/gateway.ts` · `train/*` (`TrainPage`, `useTtsQueue`, `useFillerAudio`, `useCallSession`, `SetupScreen`) · `admin/.../TenantAiKeysModal.tsx` · i18n `train.json` ×4 | `Gender`/`TtsVoice`; `tts`/`ttsFetch` `TtsParams`; gender selector + wiring; Cartesia key row. |
| Script | `gateway/scripts/generate-fillers.ts` | Gender axis + `<lang>/<gender>/` output; active-engine voice. |
| Tests | `test/tts-voices.test.ts` (new) · `test/cartesia-adapter.test.ts` (extended) · `frontend .../useTtsQueue.filler.test.ts` | Voice precedence; voiceId/language pass-through; new hook signature. |
| Docs | `gateway/.env.example` · `CLAUDE.md` | New env block + TTS abstraction rewrite. |

## New / changed env vars

| Var | Default | Notes |
|---|---|---|
| `AI_TTS_MODEL` | `gpt-4o-mini-tts-2025-12-15` | Pinned snapshot; `marin`/`cedar` live here. |
| `AI_TTS_VOICE_FEMALE` / `_MALE` | `marin` / `cedar` | Standard (OpenAI) gender voice + fallback default. |
| `AI_TTS_FALLBACK_PROVIDER` | `openai` | Re-synthesize here on a primary-TTS failure; no-op if == active. |
| `AI_CARTESIA_VOICE_ID` | — | Global default HD voice. Precedence: `_<GENDER>_<LANG>` → `_<GENDER>` → this. |
| `AI_CARTESIA_VOICE_ID_FEMALE[_EN/_DE/_RU/_UK]` | — | Audition-gated HD female voice UUIDs. |
| `AI_CARTESIA_VOICE_ID_MALE[_EN/_DE/_RU/_UK]` | — | Audition-gated HD male voice UUIDs. |

## Platform-key logic (confirmed identical to OpenAI)

Cartesia reuses the provider-generic resolver — `resolveProviderCredentials(tenantId, 'cartesia')`: own tenant
row → (if `settings.features.usePlatformAiKey`) platform-tenant `cartesia` row → env `AI_CARTESIA_API_KEY` →
`AI_PROVIDER_NOT_CONFIGURED`. The `usePlatformAiKey` switch is **single per tenant** (applies to every
provider, not per-provider). Own row always beats the platform fallback.

## Verification done (no live calls)

- Gateway: `bun run --filter gateway typecheck` / `lint` clean; `bun test test/` — **60 pass** (incl. the new
  `tts-voices` suite + extended Cartesia cases; the 401/500 ERROR log lines are the expected fault-injection);
  `build` clean.
- Frontend: `typecheck` / `lint` clean; `vitest` — **28 pass**; `build` clean.
- `graphify update .` — graph refreshed.

## Live steps that gate merge (done separately)

1. **Naturalness audition** (blind, per language × gender × difficulty) → pick HD voices → fill the
   `AI_CARTESIA_VOICE_ID_<GENDER>[_<LANG>]` env UUIDs.
2. **Regenerate the filler bank** per gender via `generate-fillers.ts` (gateway mode against a Cartesia
   gateway for HD fillers). Until then fillers are gracefully absent (calls just skip them).
3. **Apply `db/migrations/0004_cartesia_provider_credentials.sql`** (renumbered from `0044` after the
   Postgres migration). Deploys now run it automatically — staging on `deploy-staging.yml`, prod on merge to
   `main`. **Until it is applied, no per-tenant `cartesia` row can be stored** in that environment (the
   baseline CHECK rejects it, surfacing as a `DB_ERROR` 500 from the Keys modal); only the env platform key +
   fallback path works. As of 2026-07-30 it is applied in **neither** staging nor prod.
4. **Smoke:** Cartesia call in de/ru/uk (confirm resolved voiceId + language in the request), and a forced
   Cartesia 401 → OpenAI fallback (`fellBack` in usage).

## Intentionally NOT in Phase B/B+ (deferred)

- Telephony 8 kHz μ-law profile (A3, "optional") — would break `MediaSource(audio/mpeg)`; needs the Phase C
  Web-Audio path.
- `pl` (Polish) — Cartesia supports it, but it isn't a product UI language (`en/de/ru/uk` only).
- Realtime (Lane 2) gender-aware voice — realtime keeps `AI_REALTIME_VOICE`.
- **Phase C** (WS streaming + Web-Audio playback), **Phase D** (browser-direct), **Phase E** (HD-channel
  admission control) — Phase E's B+ prerequisite (gender + dual-engine voice map + filler axis) is now met.
