import { z } from 'zod';

const configSchema = z.object({
  DATABASE_URL: z.string().url(),
  UPLOADS_DIR: z.string().default('/home/deploy/sdr-uploads'),
  // Directory holding the deployed prompts.json, swapped by the prompt-deploy pipeline and
  // reloaded on SIGHUP. Unset (local dev, CI, tests) falls back to the prompts compiled into the
  // build, so the gateway never depends on the directory existing.
  PROMPTS_DIR: z.string().optional(),
  // Better Auth. BETTER_AUTH_URL is the gateway's own public origin (it mints the
  // links that land in emails), which is not the same host as FRONTEND_URL.
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 chars'),
  BETTER_AUTH_URL: z.string().url(),
  // Frontend and API sit on sibling subdomains, so the session cookie is scoped to the
  // shared parent. The prefix MUST differ per environment or a staging login overwrites
  // the prod session on that shared domain.
  AUTH_COOKIE_DOMAIN: z.string().optional(),
  AUTH_COOKIE_PREFIX: z.string().default('nb'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('Neurobound <noreply@neurobound.tech>'),
  // Where the public /lead-applications form sends its notification. Unset means an
  // application is stored and nothing is emailed — the lead is not lost, but nobody is
  // told about it, so this must be set in any environment taking real traffic.
  SALES_INBOX_EMAIL: z.string().email().optional(),
  ENCRYPTION_KEY: z.string().length(64, 'ENCRYPTION_KEY must be a 64-char hex string (32 bytes)'),
  // E8: `.trim()` on every provider key. Stray whitespace makes an illegal HTTP header value, which the
  // runtime rejects before the request leaves the process — a total, silent outage hidden by the
  // fallback. It also keeps platformKeyAvailable() honest: a whitespace-only value is not a key.
  AI_OPENAI_API_KEY: z.string().trim().optional(),
  AI_OPENAI_COMPATIBLE_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  AI_OPENAI_COMPATIBLE_API_KEY: z.string().trim().optional(),
  // E13: the Train call simulator's own text credential, so an experiment aimed at email generation
  // cannot re-engine live calls. Both are optional and have **no default** — a default base URL would
  // make the slot look configured and divert Train on a fresh install. Unset means Train inherits the
  // shared AI_OPENAI_COMPATIBLE_* credential, which is the pre-E13 behaviour.
  // Prefer the admin panel (encrypted at rest); these exist for staging, where the Compatible key has
  // historically lived in env rather than in the database.
  AI_TRAIN_COMPATIBLE_BASE_URL: z.string().url().optional(),
  AI_TRAIN_COMPATIBLE_API_KEY: z.string().trim().optional(),
  // 'mock' answers from a fixture instead of calling a provider — the local
  // end-to-end loop for Generate, where the interesting behaviour is what lands
  // in the database. Refused when NODE_ENV=production (see the refine below).
  AI_TEXT_PROVIDER: z.enum(['openai', 'openai-compatible', 'mock']).default('openai-compatible'),
  // Only read by the mock adapter: 'invalid' returns deliberately broken copy so
  // the repair attempt and the 502 validation path can be exercised.
  AI_MOCK_MODE: z.enum(['valid', 'invalid']).default('valid'),
  AI_RESEARCH_PROVIDER: z.literal('openai').default('openai'),
  // C6a: `deepgram` serves both transcription seams — the batch /ai/transcribe route and the
  // streaming uplink. Switching this moves the batch route too, which is deliberate: one provider per
  // capability keeps "which source served this turn" answerable (see metadata.sttSource).
  AI_TRANSCRIPTION_PROVIDER: z.enum(['openai', 'deepgram']).default('openai'),
  AI_TTS_PROVIDER: z.enum(['openai', 'cartesia']).default('openai'),
  AI_REALTIME_PROVIDER: z.literal('openai').default('openai'),
  AI_DEFAULT_TEXT_MODEL: z.string().default('gpt-5.6-luna'),
  AI_TRAIN_MODEL: z.string().default('gpt-5.6-luna'),
  // C7: reasoning effort for the Train chat turn only — the one call where hidden reasoning is pure
  // dead air, because it cannot be spoken, streamed or shown. Measured 2026-08-05 at 62–74 % of every
  // completion (measurements.md §7.5), which is also why a turn can miss AI_CHAT_TTFB_BUDGET_MS
  // entirely. Applied only when the model is a reasoning model (usesReasoningEffort); every other
  // text call site — coach, research, emails, sequences, campaign chat — is untouched.
  // An env var rather than a literal so the before/after comparison and any rollback are a restart,
  // not a deploy. This is the kill switch: set it to `low` to restore a thinking Train turn.
  AI_TRAIN_REASONING_EFFORT: z.enum(['none', 'low', 'medium', 'high']).default('none'),
  AI_COACH_MODEL: z.string().default('gpt-5.6-luna'),
  // The live in-call hint gets its own pin rather than sharing AI_COACH_MODEL. That one serves the
  // post-call rubric (temperature 0.3, 3000 tokens, JSON) and is the pin ops will one day move to a
  // slower reasoning model precisely because the report is not latency-bound. Sharing it would make
  // that move silently slow every hint, with a symptom pointing nowhere near the change.
  AI_COACH_HINT_MODEL: z.string().default('gpt-5.6-luna'),
  AI_COACH_HINT_TIMEOUT_MS: z.coerce.number().int().min(1000).default(6000),
  // Server-authoritative interval between hints, per tenant+user. The Realtime lane shipped this as
  // a number the gateway *told the browser*, which is a suggestion rather than a throttle.
  AI_COACH_HINT_MIN_INTERVAL_MS: z.coerce.number().int().min(0).default(20000),
  AI_RESEARCH_MODEL: z.string().default('gpt-5.6-terra'),
  AI_TRANSCRIPTION_MODEL: z.string().default('gpt-4o-mini-transcribe'),
  // Pinned dated snapshot (Phase B+) so the Standard voice/quality is reproducible; `marin`/`cedar` are
  // on this endpoint. Override with a bare `gpt-4o-mini-tts` to auto-track latest.
  AI_TTS_MODEL: z.string().default('gpt-4o-mini-tts-2025-12-15'),
  // Standard (OpenAI) gender voices — the fallback engine and the Standard-audio default (Phase B+). One
  // female + one male, both on gpt-4o-mini-tts; a Standard fallback changes only quality, not the person.
  AI_TTS_VOICE_FEMALE: z.string().default('marin'),
  AI_TTS_VOICE_MALE: z.string().default('cedar'),
  // On a Cartesia (or any primary-TTS) failure, re-synthesize the same voice-neutral text on this provider
  // (Phase B — "more stable"). Default `openai`; a no-op when it already equals the active TTS provider.
  AI_TTS_FALLBACK_PROVIDER: z.enum(['openai']).optional().default('openai'),
  // Cartesia Sonic (Phase A REST /tts/bytes MP3 drop-in; Phase B per-call language + persona→voiceId map).
  // All optional/defaulted so an OpenAI-only deployment is unaffected; only used when AI_TTS_PROVIDER=cartesia.
  AI_CARTESIA_API_KEY: z.string().trim().optional(),
  AI_CARTESIA_BASE_URL: z.string().url().default('https://api.cartesia.ai'),
  AI_CARTESIA_TTS_MODEL: z.string().default('sonic-3.5'),
  AI_CARTESIA_VERSION: z.string().default('2026-03-01'),
  // Persona→voiceId map (Phase B). Resolution precedence in tts-voices.ts:
  //   AI_CARTESIA_VOICE_ID_<GENDER>_<LANG> → AI_CARTESIA_VOICE_ID_<GENDER> → AI_CARTESIA_VOICE_ID.
  // UUIDs were chosen in the naturalness audition and are set in the deployed env (staging); the single
  // AI_CARTESIA_VOICE_ID stays the global default.
  AI_CARTESIA_VOICE_ID: z.string().optional(),
  AI_CARTESIA_VOICE_ID_FEMALE: z.string().optional(),
  AI_CARTESIA_VOICE_ID_MALE: z.string().optional(),
  AI_CARTESIA_VOICE_ID_FEMALE_EN: z.string().optional(),
  AI_CARTESIA_VOICE_ID_FEMALE_DE: z.string().optional(),
  AI_CARTESIA_VOICE_ID_FEMALE_RU: z.string().optional(),
  AI_CARTESIA_VOICE_ID_FEMALE_UK: z.string().optional(),
  AI_CARTESIA_VOICE_ID_MALE_EN: z.string().optional(),
  AI_CARTESIA_VOICE_ID_MALE_DE: z.string().optional(),
  AI_CARTESIA_VOICE_ID_MALE_RU: z.string().optional(),
  AI_CARTESIA_VOICE_ID_MALE_UK: z.string().optional(),
  // Personas the HD engine has no voice for at all, as `<gender>:<lang>` pairs (e.g. Cartesia ships no
  // female ru/uk). These are routed straight to the Standard engine — a deliberate capability gap, so it
  // must NOT look like a Cartesia outage in the logs or in `fellBack` usage metadata. Stated explicitly
  // rather than inferred from a missing voiceId, because the global AI_CARTESIA_VOICE_ID would otherwise
  // silently substitute a wrong-language/wrong-gender voice. Remove a pair once its voice exists.
  AI_CARTESIA_UNSUPPORTED_PERSONAS: z.string().default(''),
  AI_CARTESIA_SAMPLE_RATE: z.coerce.number().int().default(24000),
  AI_CARTESIA_BIT_RATE: z.coerce.number().int().default(128000),
  AI_CARTESIA_LANGUAGE: z.string().default('en'),
  // Phase C — WS streaming (raw PCM over the persistent Cartesia socket; /ai/tts/stream).
  // z.coerce.boolean() would turn the string "false" into true; parse explicitly.
  AI_TTS_STREAMING_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  // Default derived at use-site from AI_CARTESIA_BASE_URL (https→wss + /tts/websocket).
  AI_CARTESIA_WS_URL: z.string().url().optional(),
  // No first audio frame for a context within this window → AI_PROVIDER_TIMEOUT → the facade
  // falls back to the Standard engine before any response headers are committed.
  AI_CARTESIA_WS_TTFB_TIMEOUT_MS: z.coerce.number().int().min(500).default(5000),
  AI_CARTESIA_WS_IDLE_CLOSE_MS: z.coerce.number().int().min(1000).default(60000),
  // Inert while contexts are sent whole (`continue: false`); reserved for cross-sentence streaming.
  AI_CARTESIA_MAX_BUFFER_DELAY_MS: z.coerce.number().int().min(0).max(5000).optional(),
  // E14 — ceiling on one prerecorded /ai/transcribe call, applied on whichever provider is selected.
  // Exceeding it is AI_PROVIDER_TIMEOUT → 504, which the client shows as a retryable turn; without it
  // the route awaits the provider forever and the rep is left in a turn that cannot end. 15 s is wide
  // of the observed spread (0.6–3.0 s on prod and staging) so it fires on a dead upstream, not a slow one.
  AI_STT_TIMEOUT_MS: z.coerce.number().int().min(1000).default(15000),
  // C6a — Deepgram streaming STT. All optional/defaulted so an OpenAI-only deployment is unaffected;
  // read only when AI_TRANSCRIPTION_PROVIDER=deepgram. Prefer the admin panel for the key (encrypted
  // at rest); this env var is the staging/platform fallback, like AI_CARTESIA_API_KEY.
  AI_DEEPGRAM_API_KEY: z.string().trim().optional(),
  AI_DEEPGRAM_BASE_URL: z.string().url().default('https://api.deepgram.com/v1'),
  AI_DEEPGRAM_WS_URL: z.string().url().default('wss://api.deepgram.com/v1/listen'),
  // Nova-3 is the only model that covers all four shipped languages (en/de/ru/uk) — the reason the
  // vendor decision rejected Cartesia Ink, which streams English only (roadmap, C6·vendor).
  AI_DEEPGRAM_STT_MODEL: z.string().default('nova-3'),
  // C6c — send `language=multi` instead of the call's own language, so a German rep saying "sales
  // pipeline" is transcribed rather than mangled. Code-switching is what the prod calls of 2026-08-10
  // tripped over. Off by default because it trades a general model for the per-language ones and that
  // trade has not been measured; flipping it is an env change plus a reload, so it can be A/B'd live.
  AI_DEEPGRAM_MULTILINGUAL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  // The uplink kill switch, and the only switch that turns streaming *on*. Unlike
  // AI_TTS_STREAMING_ENABLED it is not paired with a per-tenant opt-in: the uplink is a service-wide
  // capability, so `settings.features.streamingStt` survives only as an opt-out for a tenant that
  // must stay on the batch path. With this off the Train turn takes today's MediaRecorder →
  // /ai/transcribe path unchanged. Defaults to false so a fresh environment ships dark until a
  // Deepgram key exists. z.coerce.boolean() would turn the string "false" into true; parse explicitly.
  AI_STT_STREAMING_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  // Trailing silence before Deepgram calls a segment final, and the word-timing fallback for rooms
  // where the audio VAD never hears silence. Deepgram's documented starting points; C6c tunes them
  // against a measured mid-sentence cut-off rate, not by ear. utterance_end_ms has a 1000 ms floor
  // and requires interim_results, which the client always sends.
  AI_DEEPGRAM_ENDPOINTING_MS: z.coerce.number().int().min(0).default(300),
  AI_DEEPGRAM_UTTERANCE_END_MS: z.coerce.number().int().min(1000).default(1000),
  // No provider frame at all within this window → AI_PROVIDER_TIMEOUT and the socket is failed, so a
  // dead upstream surfaces as an error instead of an indefinitely open turn.
  AI_DEEPGRAM_WS_TIMEOUT_MS: z.coerce.number().int().min(500).default(10000),
  // Phase E — HD-audio channel admission control. The HD engine (Cartesia) has a hard concurrent-stream
  // cap per account; a call over the cap is served by the Standard engine instead of failing. The cap is
  // per tenant (`settings.hdAudio.concurrency`); this is the default when a tenant has no override.
  // 15 = the Cartesia Scale tier. 0 pins every call to Standard, which is also how the overflow path is
  // exercised deterministically in tests.
  AI_HD_AUDIO_DEFAULT_CONCURRENCY: z.coerce.number().int().min(0).default(15),
  // A reserved channel whose client has not been heard from for this long is counted free again, so a
  // crashed/closed tab cannot hold a channel forever. 90 s = 3 missed 30 s heartbeats.
  AI_HD_CHANNEL_TTL_MS: z.coerce.number().int().min(1000).default(90000),
  // Designed-silence UX: the prospect checks in after this much rep silence, then hangs up. The hangup
  // deadline equals the channel TTL by design — the client releases the channel just as the server would
  // have reclaimed it.
  AI_IDLE_NUDGE_MS: z.coerce.number().int().min(0).default(45000),
  AI_IDLE_HANGUP_MS: z.coerce.number().int().min(0).default(90000),
  // How long an open microphone may keep holding the silence clock. An open mic counts as rep
  // activity (E7: a rep talking for a continuous minute must never be interrupted), but in `walkie`
  // mode the mic stays open until a second tap — so a forgotten tab held its HD channel forever,
  // the one genuinely unbounded hold in the system. Past this ceiling the clock resumes and the
  // normal nudge/hangup path ends the call. Three times the minute E7 protects.
  AI_IDLE_MAX_OPEN_MIC_MS: z.coerce.number().int().min(0).default(180000),
  AI_TTS_CACHE_TTL_MS: z.coerce.number().int().min(0).default(6 * 60 * 60 * 1000),
  AI_TTS_CACHE_MAX_BYTES: z.coerce.number().int().min(0).default(50 * 1024 * 1024),
  AI_CHAT_TTFB_BUDGET_MS: z.coerce.number().int().min(1000).default(5000),
  AI_CHAT_TOTAL_BUDGET_MS: z.coerce.number().int().min(5000).default(30000),
  AI_REALTIME_MODEL: z.string().default('gpt-realtime-2.1-mini'),
  AI_REALTIME_VOICE: z.string().default('marin'),
  AI_REALTIME_SECRET_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().min(1),
  FRONTEND_URL: z.string().min(1),
})
  // A boot failure, not a runtime surprise — the same contract as every other
  // invalid value here. Serving fixture emails to a paying tenant would look
  // like a working system, which is the worst way for this to fail.
  .refine((value) => !(value.NODE_ENV === 'production' && value.AI_TEXT_PROVIDER === 'mock'), {
    message: 'AI_TEXT_PROVIDER=mock is not allowed when NODE_ENV=production',
    path: ['AI_TEXT_PROVIDER'],
  });

// Legacy env names (pre provider-neutral rework) still documented in CLAUDE.md
// and used by existing .env files — accept them as fallbacks.
const env = {
  ...process.env,
  AI_OPENAI_API_KEY: process.env.AI_OPENAI_API_KEY ?? process.env.OPENAI_API_KEY,
  AI_OPENAI_COMPATIBLE_BASE_URL:
    process.env.AI_OPENAI_COMPATIBLE_BASE_URL ?? process.env.OPENAI_COMPATIBLE_BASE_URL,
  AI_OPENAI_COMPATIBLE_API_KEY:
    process.env.AI_OPENAI_COMPATIBLE_API_KEY ?? process.env.OPENAI_COMPATIBLE_API_KEY,
};

const parsed = configSchema.safeParse(env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;
export type Config = typeof config;
