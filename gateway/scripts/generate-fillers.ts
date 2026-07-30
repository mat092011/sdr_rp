/**
 * Pre-generate the Train filler-audio bank (Phase 2 C1; warmth axis 2026-07-29).
 *
 * Run from the gateway/ dir so .env resolves:
 *   bun run generate-fillers            (skips files that already exist)
 *   bun run generate-fillers -- --force (regenerate everything)
 *
 * Two synthesis modes:
 *   - Direct OpenAI (default): needs AI_OPENAI_API_KEY (or legacy OPENAI_API_KEY); applies the
 *     exact warmthInstructions() strings locally and always produces the OpenAI voice → `openai/` folder.
 *   - Via a running gateway: set FILLER_GATEWAY_URL + FILLER_GATEWAY_JWT to POST /ai/tts with
 *     { language, gender, warmth } instead — the gateway computes the identical tone and uses the tenant's
 *     own TTS key. The engine folder is taken from this script's AI_TTS_PROVIDER, which must match the
 *     target gateway's engine (run once per engine to fill both cartesia/ and openai/).
 *
 * Output: gateway/assets/fillers/<engine>/<lang>/<gender>/<bucket>-<n>.mp3, served by the gateway route
 * GET /ai/filler (train-assets.ts). Tone is keyed by the live **warmth** level (cold/neutral/warm) instead
 * of personality/difficulty, so the filler reflects the prospect's current receptiveness. The phrases are
 * semantically-empty thinking sounds — a filler must never be able to contradict the prospect's real reply.
 * Regenerate the bank whenever the engine or the per-gender voice changes.
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import OpenAI from 'openai';
import { config } from '../src/config.js';
import { warmthInstructions, warmthBucket, type WarmthBucket } from '../src/services/ai/ai-api.service.js';
import { resolveOpenAiVoice, type Gender } from '../src/services/ai/tts-voices.js';

const MODEL = config.AI_TTS_MODEL;
const LANGS = ['en', 'de', 'ru', 'uk'] as const;
const GENDERS: Gender[] = ['female', 'male'];

// Representative warmth per bucket → drives the baked tone (cold = curt/flat, warm = engaged).
const BUCKET_WARMTH: Record<WarmthBucket, number> = { cold: 1, neutral: 5, warm: 9 };
const BUCKETS = Object.keys(BUCKET_WARMTH) as WarmthBucket[];

// Semantically empty thinking sounds only — a filler must never be able to contradict the
// prospect's actual reply. Non-English strings are voice-input data (same as i18n resources).
// The Cyrillic forms use a doubled vowel + period rather than a bare "…": ultra-short interjections
// like "Хм…" render as ~0.12 s near-silence under some warmth instructions (gpt-4o-mini-tts quirk,
// confirmed on staging 2026-07-30); "Хм-м." renders a full ~1 s thinking sound on both engines.
const PHRASES: Record<(typeof LANGS)[number], [string, string, string]> = {
  en: ['Hmm…', 'Mm-hm.', 'So…'],
  de: ['Hm…', 'Mhm.', 'Also…'],
  ru: ['Хм-м.', 'Мм-м.', 'Так.'],
  uk: ['Хм-м.', 'Мм-м.', 'Ну.'],
};

const force = process.argv.includes('--force');
const gatewayUrl = process.env.FILLER_GATEWAY_URL;
const gatewayJwt = process.env.FILLER_GATEWAY_JWT;
const apiKey = process.env.AI_OPENAI_API_KEY ?? process.env.OPENAI_API_KEY;
if (!gatewayUrl && !apiKey) {
  console.error(
    'Missing AI_OPENAI_API_KEY (or legacy OPENAI_API_KEY); alternatively set FILLER_GATEWAY_URL + FILLER_GATEWAY_JWT.',
  );
  process.exit(1);
}
if (gatewayUrl && !gatewayJwt) {
  console.error('FILLER_GATEWAY_URL is set but FILLER_GATEWAY_JWT is missing.');
  process.exit(1);
}

// Gateway mode routes through the active engine; direct mode always produces the OpenAI voice.
const engine = gatewayUrl ? config.AI_TTS_PROVIDER : 'openai';
const scriptDir = dirname(fileURLToPath(import.meta.url));
const outRoot = resolve(scriptDir, '../assets/fillers', engine);
const client = gatewayUrl ? null : new OpenAI({ apiKey: apiKey! });
// The gateway /ai/tts route is rate-limited to 40/min; pace under it.
const delayMs = gatewayUrl ? 1600 : 250;

interface Job {
  lang: (typeof LANGS)[number];
  gender: Gender;
  bucket: WarmthBucket;
  warmth: number;
  file: string;
  input: string;
}

function buildJobs(): Job[] {
  const jobs: Job[] = [];
  for (const lang of LANGS) {
    for (const gender of GENDERS) {
      for (const bucket of BUCKETS) {
        PHRASES[lang].forEach((input, i) => {
          jobs.push({ lang, gender, bucket, warmth: BUCKET_WARMTH[bucket], file: `${bucket}-${i + 1}.mp3`, input });
        });
      }
    }
  }
  return jobs;
}

async function synthesize(job: Job): Promise<Buffer> {
  if (gatewayUrl) {
    const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${gatewayJwt}` },
      body: JSON.stringify({ text: job.input, language: job.lang, gender: job.gender, warmth: job.warmth }),
    });
    if (!res.ok) throw new Error(`gateway ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return Buffer.from(await res.arrayBuffer());
  }
  const response = await client!.audio.speech.create({
    model: MODEL,
    voice: resolveOpenAiVoice(job.gender),
    input: job.input,
    response_format: 'mp3',
    instructions: warmthInstructions(job.warmth),
  });
  return Buffer.from(await response.arrayBuffer());
}

async function main(): Promise<void> {
  const jobs = buildJobs();
  console.log(`Engine: ${engine} (${gatewayUrl ? 'gateway' : 'direct-OpenAI'} mode) → ${outRoot}`);
  // Sanity: the bucket helper and BUCKET_WARMTH must agree, or clips land in the wrong folder at runtime.
  for (const bucket of BUCKETS) {
    if (warmthBucket(BUCKET_WARMTH[bucket]) !== bucket) {
      console.error(`Bucket mismatch: warmthBucket(${BUCKET_WARMTH[bucket]}) !== ${bucket}`);
      process.exit(1);
    }
  }
  let written = 0;
  let skipped = 0;
  let failed = 0;

  for (const job of jobs) {
    const dir = resolve(outRoot, job.lang, job.gender);
    mkdirSync(dir, { recursive: true });
    const path = resolve(dir, job.file);
    if (!force && existsSync(path)) {
      skipped += 1;
      continue;
    }
    try {
      writeFileSync(path, await synthesize(job));
      written += 1;
      console.log(`ok   ${engine}/${job.lang}/${job.gender}/${job.file}`);
      await new Promise((r) => setTimeout(r, delayMs));
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${engine}/${job.lang}/${job.gender}/${job.file}: ${(error as Error).message}`);
    }
  }

  console.log(`\nDone: ${written} written, ${skipped} skipped, ${failed} failed (of ${jobs.length}).`);
  if (failed > 0) process.exit(1);
}

void main();
