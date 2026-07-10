import { z } from 'zod';

const configSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  ENCRYPTION_KEY: z.string().length(64, 'ENCRYPTION_KEY must be a 64-char hex string (32 bytes)'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_COMPATIBLE_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  OPENAI_COMPATIBLE_API_KEY: z.string().optional(),
  CHAT_MODEL: z.string().default('gpt-4o-mini'),
  TRAIN_CHAT_MODEL: z.string().default('gpt-4o-mini'),
  COACH_MODEL: z.string().default('gpt-4o-mini'),
  RESEARCH_MODEL: z.string().default('gpt-4o'),
  TRANSCRIPTION_MODEL: z.string().default('gpt-4o-mini-transcribe'),
  TTS_MODEL: z.string().default('gpt-4o-mini-tts'),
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
