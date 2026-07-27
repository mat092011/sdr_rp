import { z } from 'zod';

const configSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  ENCRYPTION_KEY: z.string().length(64, 'ENCRYPTION_KEY must be a 64-char hex string (32 bytes)'),
  AI_OPENAI_API_KEY: z.string().optional(),
  AI_OPENAI_COMPATIBLE_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  AI_OPENAI_COMPATIBLE_API_KEY: z.string().optional(),
  AI_TEXT_PROVIDER: z.enum(['openai', 'openai-compatible']).default('openai-compatible'),
  AI_RESEARCH_PROVIDER: z.literal('openai').default('openai'),
  AI_TRANSCRIPTION_PROVIDER: z.literal('openai').default('openai'),
  AI_TTS_PROVIDER: z.literal('openai').default('openai'),
  AI_REALTIME_PROVIDER: z.literal('openai').default('openai'),
  AI_DEFAULT_TEXT_MODEL: z.string().default('gpt-5.6-luna'),
  AI_TRAIN_MODEL: z.string().default('gpt-5.6-luna'),
  AI_COACH_MODEL: z.string().default('gpt-5.6-luna'),
  AI_RESEARCH_MODEL: z.string().default('gpt-5.6-terra'),
  AI_TRANSCRIPTION_MODEL: z.string().default('gpt-4o-mini-transcribe'),
  AI_TTS_MODEL: z.string().default('gpt-4o-mini-tts'),
  AI_TTS_CACHE_TTL_MS: z.coerce.number().int().min(0).default(6 * 60 * 60 * 1000),
  AI_TTS_CACHE_MAX_BYTES: z.coerce.number().int().min(0).default(50 * 1024 * 1024),
  AI_CHAT_TTFB_BUDGET_MS: z.coerce.number().int().min(1000).default(5000),
  AI_CHAT_TOTAL_BUDGET_MS: z.coerce.number().int().min(5000).default(30000),
  AI_REALTIME_MODEL: z.string().default('gpt-realtime-2.1-mini'),
  AI_REALTIME_VOICE: z.string().default('marin'),
  AI_REALTIME_SECRET_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
  AI_REALTIME_IDLE_TIMEOUT_MS: z.coerce.number().int().min(0).max(60000).default(8000),
  AI_REALTIME_NOISE_REDUCTION: z.enum(['near_field', 'far_field', 'off']).default('near_field'),
  AI_REALTIME_REASONING_EFFORT: z.enum(['low', 'medium']).optional(),
  // z.coerce.boolean() would turn the string "false" into true; parse explicitly.
  AI_REALTIME_COACH_HINTS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().min(1),
  FRONTEND_URL: z.string().min(1),
  // Public base URL of THIS gateway (e.g. https://api-staging.neurobound.tech),
  // used to build one-click unsubscribe links in outbound email footers. When
  // unset, emails still carry a reply-to-unsubscribe instruction (which the
  // reply classifier honours) — just no clickable link / List-Unsubscribe URL.
  PUBLIC_API_URL: z.string().url().optional(),
  // Agent Creator sending vendor + webhook auth. Optional: unset = mock vendor,
  // and the reply webhook is disabled (fail-closed) until a secret is set.
  SENDING_PROVIDER: z.string().default('mock'),
  AGENT_WEBHOOK_SECRET: z.string().optional(),
  // Background scheduler: drives due sends + polls mailboxes for replies.
  // Off by default; enable on exactly one gateway instance.
  AGENT_SCHEDULER_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  AGENT_SCHEDULER_INTERVAL_MS: z.coerce.number().int().min(15000).default(60000),
  // Teleprompter dialer transport. 'none' = browser-mic only (default); a real
  // dialer (e.g. 'twilio') streams both-sides audio server-side and needs its
  // own credentials — added in a later increment.
  TELEPROMPTER_DIALER_PROVIDER: z.enum(['none', 'twilio']).default('none'),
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
