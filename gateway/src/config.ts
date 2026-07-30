import { z } from 'zod';

const configSchema = z.object({
  DATABASE_URL: z.string().url(),
  UPLOADS_DIR: z.string().default('/home/deploy/sdr-uploads'),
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
