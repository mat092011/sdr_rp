# TTS Quality Improvement — Research & Implementation Plan

**Feature:** `train` (AI call simulator)
**Status:** Research complete · implementation not started
**Date:** 2026-06-08

> **TL;DR** — Replace the hardcoded OpenAI `tts-1` engine with **Cartesia Sonic** (most realistic low-latency voices in the affordable tier, covers en/de/pl/uk, native telephony μ-law/8kHz output), placed behind a **swappable `TtsProvider` abstraction** in the gateway (so OpenAI stays as a fallback and Azure/Piper can be added later). Add **persona→voice mapping** and a **configurable telephony-vs-HD audio profile** so calls genuinely sound like a phone call. The existing pipeline (sentence-level streaming, `MediaSource` playback, barge-in) is already good and stays. **German and Polish are net-new languages** to wire up. At realistic volumes (a 5-min call ≈ 800–2000 chars ≈ **$0.03–0.07/call**), managed is both cheaper and safer to scale than renting German-capable GPUs. (One exception worth auditioning: a **self-hosted Kokoro German fine-tune** runs on CPU at near-zero marginal cost for en/de — see §3.)

Decisions locked with stakeholders:
- **Deployment:** Managed provider behind a swappable TTS-provider abstraction.
- **Priority:** Realism / natural voice → lead recommendation **Cartesia Sonic**.
- **Phone sound:** Configurable telephony (8kHz μ-law) vs full-band HD, per call/tenant.

---

## 1. Context — why this work

The `train` feature is an AI call simulator that should feel like a **real phone call** with a prospect. Today the spoken voice is the weakest link in the illusion:

- TTS is **OpenAI `tts-1`** — an older, robotic model — hardcoded in [`gateway/src/services/ai.service.ts`](../gateway/src/services/ai.service.ts) (`textToSpeech()`, ~L390-406) and exposed at [`gateway/src/routes/ai/tts.ts`](../gateway/src/routes/ai/tts.ts) (~L12-31). Voice is hardcoded to `nova`.
- Output is **full-band 24kHz MP3** — it sounds like a podcast/voiceover, not a phone line.
- The **voice is not tied to the persona**. Every simulated prospect (skeptical / friendly / busy / analytical / champion) sounds identical.
- **German and Polish are not wired up at all.** Current speech languages are en / ru / uk only (`SPEECH_LANG` in [`frontend/src/features/train/TrainPage.tsx`](../frontend/src/features/train/TrainPage.tsx) ~L26-30). The product target is **en + de primary, pl + uk optional**.

Goal: **stable, fast, realistic, scalable, cheap** TTS, configurable per language and persona, that can be made to sound like an authentic phone call.

The good news: the surrounding pipeline is already well built for low latency — sentence-level streaming, `MediaSource` chunked playback, and barge-in are in place. The fix is mostly **swapping the engine** and **adding a thin abstraction + config**, not re-architecting.

## 2. Current implementation (baseline)

| Aspect | Today |
|---|---|
| TTS provider/model | OpenAI `tts-1` (hardcoded) |
| Voice | `nova` (hardcoded default), 6 OpenAI voices possible |
| Audio format | MP3, ~24kHz, full-band |
| Transport | Chunked HTTP (`Transfer-Encoding: chunked`), `Content-Type: audio/mpeg` |
| Frontend playback | `MediaSource` + `SourceBuffer` streaming (`useTtsQueue.ts`, `MS_MIME='audio/mpeg'`), blob fallback |
| Text chunking | Per-sentence enqueue (`streamParsing.ts` `splitIntoSentences()`, ~140-char soft cap) → ordered TTS queue |
| Turn loop | `useStreamingTurn.ts`: record → Whisper STT → chat LLM stream → per-sentence TTS → ordered playback; barge-in via RMS (`useBargeIn.ts` / `useBargeInController.ts`) |
| STT | OpenAI `whisper-1` (`transcribe()` ~L354-388) — **out of scope for this work** |
| Persona → voice | **No mapping** (personalities in `gateway/src/routes/ai/chat.ts` ~L47-88, prompts in `train-prompts.service.ts`) |
| Per-tenant voice config | None (voice is a per-request param) |
| Usage tracking | `tts_generated` event, metadata `{ charCount, voice }` |
| Languages live | en, ru, uk (no de/pl) |

**Integration seams (where a new engine plugs in):**
1. [`gateway/src/services/ai.service.ts`](../gateway/src/services/ai.service.ts) → `textToSpeech(tenantId, text, voice)` returns `NodeJS.ReadableStream` (+ `resolveApiKey()` pattern, `tenant_ai_keys` table, `encrypt/decrypt`).
2. [`gateway/src/routes/ai/tts.ts`](../gateway/src/routes/ai/tts.ts) → request schema + response headers + `track()` usage call.
3. [`frontend/src/api/gateway.ts`](../frontend/src/api/gateway.ts) → `tts()` / `ttsFetch()` (~L348-377).
4. [`frontend/src/features/train/useTtsQueue.ts`](../frontend/src/features/train/useTtsQueue.ts) → playback (`MS_MIME`, `canStream`).
5. [`gateway/src/types/index.ts`](../gateway/src/types/index.ts) → `UsageEventMetadata`.

## 3. Options evaluated

Filtered against: realism, latency, cost, **en/de/pl/uk** coverage, scalability, and OSS/self-host.

### Hard language filter eliminates several "obvious" picks
- **Kokoro-82M** (fastest/cheapest OSS, Apache-2.0): base model officially lists only **9 languages (en, ja, zh, es, fr, hi, it, pt-br) — no German in core.** ⚠️ **But German is reachable two ways:** (a) a misaki/`espeak-ng` G2P wrapper that routes German phonemes through the English voices ([Thomcle/kokoro_german](https://github.com/Thomcle/kokoro_german)) — likely **English-accented**; and (b) **actual German fine-tunes** trained on German speech — e.g. `dida-80b/kokoro-deutsch-hui-base` (HUI-Audio-Corpus-German, 51 speakers/~51h, CC0; [semidark/kokoro-deutsch](https://github.com/semidark/kokoro-deutsch)) and `Tundragoon/Kokoro-German`. These reopen Kokoro as a **cheap self-hosted en+de engine** — but quality is unverified and maturity is low (the best fine-tune self-describes as *"a base model, not a finished voice"*), so **audition required**. Still **no Polish/Ukrainian**.
- **Deepgram Aura-2**: 7 languages (en, es, fr, de, nl, it, ja). German ✓ but **no Polish/Ukrainian.** ❌ Partial.
- **XTTS-v2 / F5-TTS**: cover de/pl/uk but **non-commercial licenses** (CPML / CC-BY-NC) + Coqui defunct. ❌ Commercial risk.

### Managed candidates
| Provider | Realism | TTFA (latency) | Langs (en/de/pl/uk) | Telephony out | ~Cost /1M chars | Notes |
|---|---|---|---|---|---|---|
| **Cartesia Sonic** ⭐ | Very high (conversational, laughter/emotion) | ~40–150ms | **all 4 ✓** (42 langs) | **native `pcm_mulaw`@8kHz ✓** | ~$30–39 (credit/min model) | WebSocket streaming. **Concurrency caps per tier (2→15→custom)** — the main scale watch-item. |
| ElevenLabs Flash/Turbo | Highest | ~75ms | all 4 ✓ (29+) | yes | $$$ (highest) | Best quality, but budget-unfriendly. Good "ceiling" reference. |
| Azure Neural TTS | Good (less "alive") | low-moderate | **all 4 ✓** (140+ langs, many voices each) | via 8kHz/SSML | ~$16 (less at volume) | Cheapest-at-scale + most reliable scaling + widest langs. Best fallback / cost option. |
| Google Cloud (Chirp3 HD) | Good–high | moderate | all 4 ✓ (50+) | 8kHz options | ~$4–16 | Strong, natural Chirp3 voices. |
| OpenAI `gpt-4o-mini-tts` | Medium-high, **steerable** via `instructions` | moderate | passable de/pl/uk | re-encode | ~$12 (~$0.015/min) | **Same SDK** as today → one-line upgrade. Great day-0 stopgap + fallback. |
| Rime / Inworld | High | sub-100–200ms | English-centric for de/pl/uk | yes | ~$20–30 | Strong English, weaker for our non-English set. |

### Self-host OSS candidates (reference / future cost optimization)
| Model | License | Langs en/de/pl/uk | Hardware | Realism | Verdict |
|---|---|---|---|---|---|
| **Kokoro-82M (+ de fine-tune)** | Apache-2.0 / CC0 | **en + de** (German via community fine-tune; **no pl/uk**) | **CPU** or tiny GPU (RTF ~0.03) | Good-for-size | Cheapest/fastest self-host for **en+de only** — *if* the German audition passes. |
| **Piper** | MIT | community voices for **all 4** | **CPU only** (cheapest) | Robotic-ish | Best "cheap + self-host + all 4". Fallback/bulk, not "wow". |
| Orpheus 3B | Apache-2.0 | en + de (multilingual pack); pl/uk weak | **H100-class GPU** | High | ~7–25 streams/H100. Realistic but pricey + ops. |
| Fish Speech | Apache-2.0 | en/de/pl ✓ (uk uncertain) | GPU | High | Viable but GPU ops + uk gap. |
| Sesame CSM-1B | Apache-2.0 | en base; others need fine-tune | modest GPU | High (MOS ~4.6–4.7) | Conversational but needs fine-tuning for de/pl/uk. |

### The cost reality that drives "managed-first"
A 5-minute training call is only ~800–2000 characters of prospect speech → **~$0.03–0.07/call on Cartesia, ~half on Azure.** Even 10k calls/month ≈ $280–700 (Cartesia) / ~$150–350 (Azure). Renting a German-capable GPU (Orpheus/Fish need H100-class) is **~$750–1500+/mo before ops**, and "scaling GPUs safely" is real work. **Managed wins on both cost and safety until very high volume** — and the abstraction layer keeps the door open to self-hosting (Piper on CPU, or Orpheus on GPU) later if volume justifies it.

## 4. Recommendation

**Primary engine: Cartesia Sonic**, behind a **gateway TTS-provider abstraction**, with **OpenAI retained as fallback**, **Azure as the documented cost/scale alternative**, and a **configurable telephony audio profile**.

Why Cartesia: best realism in the affordable tier + lowest latency + covers **all four languages** + **native telephony μ-law/8kHz** (directly serves "sound like a real phone call") + WebSocket streaming that beats today's buffered-per-sentence HTTP. The abstraction neutralizes its one weakness (per-tier concurrency caps + vendor lock-in) by allowing fallback/routing.

## 5. Target architecture

```
Train UI ──POST /ai/tts {text, voice?, language, audioProfile, persona?}──▶ Gateway
                                                                              │
                                                  resolveTtsProvider(tenant)  │  (env default TTS_PROVIDER + optional per-tenant override)
                                                                              ▼
                                   ┌─────────────── TtsProvider interface ───────────────┐
                                   │  CartesiaTtsProvider (primary, WS stream)            │
                                   │  OpenAiTtsProvider   (fallback / day-0 quick win)    │
                                   │  (future) AzureTtsProvider / PiperTtsProvider        │
                                   └──────────────────────────────────────────────────────┘
                                                                              │
                          audioProfile='telephony' → narrowband μ-law/8kHz (+optional line noise)
                          audioProfile='hd'        → full-band                                  │
                                                                              ▼
                                       stream (MP3/Opus container) ──▶ frontend MediaSource (unchanged path)
```

**Key design choices**
- **`TtsProvider` interface**: `synthesize(text, { voice, language, audioProfile, format }) → ReadableStream`. Mirrors the existing multi-provider chat pattern (`tenant.aiProvider` + `resolveApiKey`).
- **Provider selection**: platform default via `TTS_PROVIDER` env; optional per-tenant override stored alongside other AI settings. (Decision to confirm: platform-level `CARTESIA_API_KEY` — TTS is a shared platform capability today — vs per-tenant key in `tenant_ai_keys.cartesia_key_enc`. Lean platform-level for TTS; keep consistent with the per-tenant AI-keys policy.)
- **Keep MP3/Opus as the wire format to the browser** so `useTtsQueue.ts` playback stays unchanged. For telephony realism, request narrowband from the provider and **re-encode to a streamable container in the gateway** (the gateway owns the "telephony DSP", so the effect works for *every* provider, not just Cartesia). Alternative (raw μ-law + Web Audio decode on frontend) is documented but secondary.
- **Persona → voice mapping**: a config table mapping `personality × gender × language → voiceId` (per provider). Resolves the spoken voice from the call's persona when the request doesn't pin a voice explicitly — so each prospect sounds like a distinct person.

## 6. Phased implementation

- **Phase 0 — Day-0 quick win (optional, ~1 line):** swap `tts-1` → `gpt-4o-mini-tts` in `textToSpeech()` (same OpenAI SDK), optionally pass `instructions` for tone. Immediate naturalness bump while Cartesia is built.
- **Phase 1 — Provider abstraction + Cartesia:** add `TtsProvider` interface + `CartesiaTtsProvider` + `OpenAiTtsProvider`; route `textToSpeech()` through it; `TTS_PROVIDER` env + key handling; frontend unchanged (full-band MP3). Extend `tts_generated` metadata `{ provider, model, language, audioProfile, charCount }`.
- **Phase 2 — Persona→voice + language wiring:** voice map (personality×gender×language→voiceId); extend `/ai/tts` schema (`voice?`, `language`, `audioProfile`, `persona?`) and `gateway.ts` `tts/ttsFetch`; wire **de/pl/uk** through `SPEECH_LANG` + setup selector; resolve voice from persona.
- **Phase 3 — Configurable telephony mode:** `audioProfile: 'telephony' | 'hd'` per call/tenant; telephony → request narrowband μ-law/8kHz (Cartesia native) and re-encode to streamable container in gateway; optional subtle line-noise/ambience; default per tenant setting, overridable per call.
- **Phase 4 — Latency & streaming polish:** Cartesia **WebSocket** end-to-end (gateway consumes WS, re-emits chunked to client); pre-connect/warm socket; keep sentence chunking + barge-in; measure TTFA before/after.

## 7. Evaluation spike (do this before committing Phase 1)

Realism is subjective — settle it with ears, not specs:
1. Generate side-by-side samples for **Cartesia vs OpenAI `gpt-4o-mini-tts` vs self-hosted Kokoro-German (en/de only) vs Azure** across **en/de/pl/uk**, each persona, **telephony vs HD**. A starter harness lives in [`tts-audition/`](../tts-audition/) (German samples auditionable by ear).
2. Blind-rate with a couple of reps (naturalness + "does this sound like a real phone prospect?").
3. Lock the per-persona/per-language **voice map** and the default `audioProfile` from the winner.
4. Sanity-check **Cartesia concurrency caps** against expected simultaneous-call volume → pick tier / confirm fallback.

## 8. Verification (for when implementation happens)

- Run `npm run dev:gateway` + `npm run dev:frontend`; start a training call.
- **English + German** calls produce natural speech; **pl/uk** selectable and intelligible.
- Toggle `audioProfile`: telephony noticeably "phone-like" (band-limited) vs HD; both stream and play via existing `MediaSource` path.
- **Barge-in** still interrupts playback; **per-sentence streaming** still starts audio quickly (measure TTFA — expect improvement vs `tts-1`).
- Different personas → **different voices**.
- `usage_events` shows `tts_generated` with new metadata; `await track()` preserved.
- Provider fallback: force a Cartesia failure → OpenAI path still serves audio.

## 9. Risks & mitigations

- **Cartesia concurrency caps (2→15→custom):** main scale risk → size tier to peak simultaneous calls; abstraction enables overflow/fallback to OpenAI/Azure; consider per-tenant queueing.
- **Vendor lock-in:** mitigated by `TtsProvider` abstraction (swap without touching frontend).
- **Telephony playback complexity:** prefer gateway-side re-encode to keep frontend playback untouched; raw-μ-law/Web-Audio path is the documented fallback.
- **uk/pl voice quality unknown until heard:** verify in the spike; Azure/Piper as language fallback if a Cartesia voice disappoints.
- **Key/policy:** confirm platform-level vs per-tenant Cartesia key consistent with the per-tenant AI-keys policy.
- **STT untouched:** Whisper stays; this work is TTS-only.

## 10. Sources

**Landscape, latency & pricing (2026)**
- AssemblyAI — Top text-to-speech APIs: https://www.assemblyai.com/blog/top-text-to-speech-apis
- Gradium — TTS Latency Benchmark 2026 (TTFA): https://gradium.ai/content/tts-latency-benchmark-2026
- Gradium — Best TTS API for voice agents: https://gradium.ai/content/best-text-to-speech-api-voice-agents
- Speechmatics — Best TTS APIs 2026: https://www.speechmatics.com/company/articles-and-news/best-tts-apis-in-2025-top-12-text-to-speech-services-for-developers
- Gladia — Best TTS APIs 2026: https://www.gladia.io/blog/best-tts-apis-for-developers-in-2026-top-7-text-to-speech-services
- Deepgram — Best TTS APIs 2026: https://deepgram.com/learn/best-text-to-speech-apis-2026
- Coval — Best TTS providers 2026 (why vendor benchmarks lie): https://www.coval.ai/blog/best-text-to-speech-providers-in-2026-how-to-choose-(and-why-vendor-benchmarks-lie)/
- LeanVox — TTS API pricing comparison 2026: https://leanvox.com/blog/tts-api-pricing-comparison-2026

**Open-source models**
- BentoML — Open-source TTS models: https://www.bentoml.com/blog/exploring-the-world-of-open-source-text-to-speech-models
- Inferless — 12 open-source TTS compared: https://www.inferless.com/learn/comparing-different-text-to-speech---tts--models-part-2
- Modal — Top open-source TTS: https://modal.com/blog/open-source-tts
- KDnuggets — Top 5 open-source TTS: https://www.kdnuggets.com/top-5-text-to-speech-open-source-models
- Kokoro-82M model card: https://huggingface.co/hexgrad/Kokoro-82M — language list (`VOICES.md`): https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md

**Provider specifics**
- Cartesia — Sonic / pricing / Ukrainian / formats: https://www.cartesia.ai/sonic · https://www.cartesia.ai/pricing · https://cartesia.ai/languages/ukrainian · https://docs.cartesia.ai/build-with-cartesia/capability-guides/choosing-tts-parameters
- Deepgram Aura-2 languages: https://deepgram.com/learn/aura-2-now-speaks-dutch-french-german-italian-japanese · https://developers.deepgram.com/docs/tts-models
- Amazon Polly — generative voices + bidirectional streaming (Mar 2026): https://aws.amazon.com/about-aws/whats-new/2026/03/amazon-polly-expands-TTS-new-voices-and-bidirectional-streaming/
- Azure/Google/Polly comparison: https://speechify.com/blog/wavenet-vs-azure-vs-polly-ultimate-guide/

**Self-hosting economics**
- Spheron — Deploy open-source TTS on GPU cloud 2026: https://www.spheron.network/blog/deploy-open-source-tts-gpu-cloud-2026/
- Simplismart — Orpheus TTS in production: https://simplismart.ai/blog/orpheus-tts-simplismart
- Baseten — Orpheus TTS: https://www.baseten.co/library/orpheus-tts/
- Sesame CSM: https://github.com/SesameAILabs/csm · https://huggingface.co/sesame/csm-1b
