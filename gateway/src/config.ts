import { z } from 'zod';

const configSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  ENCRYPTION_KEY: z.string().length(64, 'ENCRYPTION_KEY must be a 64-char hex string (32 bytes)'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_COMPATIBLE_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  OPENAI_COMPATIBLE_API_KEY: z.string().optional(),
  CHAT_MODEL: z.string().default('gpt-5.6-luna'),
  TRAIN_CHAT_MODEL: z.string().default('gpt-5.6-luna'),
  COACH_MODEL: z.string().default('gpt-5.6-luna'),
  RESEARCH_MODEL: z.string().default('gpt-5.6-terra'),
  TRANSCRIPTION_MODEL: z.string().default('gpt-4o-mini-transcribe'),
  TTS_MODEL: z.string().default('gpt-4o-mini-tts'),
  REALTIME_MODEL: z.string().default('gpt-realtime-2.1-mini'),
  REALTIME_VOICE: z.string().default('marin'),
  REALTIME_SECRET_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().min(1),
  FRONTEND_URL: z.string().min(1),
});

const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;
export type Config = typeof config;
