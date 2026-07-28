/**
 * Pre-generate the Train filler-audio bank (Phase 2 C1).
 *
 * Run from the gateway/ dir so .env resolves:
 *   bun run generate-fillers            (skips files that already exist)
 *   bun run generate-fillers -- --force (regenerate everything)
 *
 * Two synthesis modes:
 *   - Direct OpenAI (default): needs AI_OPENAI_API_KEY (or legacy OPENAI_API_KEY); applies the
 *     exact ttsInstructions() strings locally.
 *   - Via a running gateway: set FILLER_GATEWAY_URL + FILLER_GATEWAY_JWT to POST /ai/tts with
 *     personality/difficulty instead — the gateway computes the identical instructions and uses
 *     the tenant's own TTS key. Useful when no platform key exists (prod convention).
 *
 * Output: frontend/public/fillers/<lang>/<gender>/<personality>-d<difficulty>-<n>.mp3 (+ neutral-<n>.mp3),
 * served by Vite at /fillers/... . The bank carries a **gender** axis (Phase B+) so the filler timbre
 * matches the live prospect voice, which is resolved server-side from { gender, language }. Persona cells
 * use the exact ttsInstructions() strings from the live TTS path; the neutral set is generated without
 * instructions, matching live TTS for calls where no personality is set.
 *
 * To generate **Cartesia HD** fillers (the primary engine), use gateway mode against a gateway running
 * with AI_TTS_PROVIDER=cartesia + the AI_CARTESIA_VOICE_ID* map — it routes /ai/tts through the active
 * engine. Direct-OpenAI mode always produces the OpenAI Standard voice (marin/cedar) for the gender.
 * Regenerate the bank whenever the engine or the per-gender voice changes.
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import OpenAI from 'openai';
import { config } from '../src/config.js';
import { ttsInstructions, type TtsPersonality } from '../src/services/ai/ai-api.service.js';
import { resolveOpenAiVoice, type Gender } from '../src/services/ai/tts-voices.js';

const MODEL = config.AI_TTS_MODEL;
const LANGS = ['en', 'de', 'ru', 'uk'] as const;
const GENDERS: Gender[] = ['female', 'male'];
const PERSONALITIES: TtsPersonality[] = ['skeptical', 'friendly', 'busy', 'analytical', 'champion'];
const DIFFICULTIES = [1, 2, 3] as const;

// Semantically empty thinking sounds only — a filler must never be able to contradict the
// prospect's actual reply. Non-English strings are voice-input data (same as i18n resources).
const PHRASES: Record<(typeof LANGS)[number], [string, string, string]> = {
  en: ['Hmm…', 'Mm-hm.', 'So…'],
  de: ['Hm…', 'Mhm.', 'Also…'],
  ru: ['Хм…', 'Мм…', 'Так…'],
  uk: ['Хм…', 'Мм…', 'Ну…'],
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

const scriptDir = dirname(fileURLToPath(import.meta.url));
const outRoot = resolve(scriptDir, '../../frontend/public/fillers');
const client = gatewayUrl ? null : new OpenAI({ apiKey: apiKey! });
// The gateway /ai/tts route is rate-limited to 40/min; pace under it.
const delayMs = gatewayUrl ? 1600 : 250;

interface Job {
  lang: (typeof LANGS)[number];
  gender: Gender;
  file: string;
  input: string;
  personality?: TtsPersonality;
  difficulty?: number;
}

function buildJobs(): Job[] {
  const jobs: Job[] = [];
  for (const lang of LANGS) {
    for (const gender of GENDERS) {
      PHRASES[lang].forEach((input, i) => {
        jobs.push({ lang, gender, file: `neutral-${i + 1}.mp3`, input });
        for (const personality of PERSONALITIES) {
          for (const difficulty of DIFFICULTIES) {
            jobs.push({ lang, gender, file: `${personality}-d${difficulty}-${i + 1}.mp3`, input, personality, difficulty });
          }
        }
      });
    }
  }
  return jobs;
}

async function synthesize(job: Job): Promise<Buffer> {
  if (gatewayUrl) {
    const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${gatewayJwt}` },
      body: JSON.stringify({
        text: job.input,
        language: job.lang,
        gender: job.gender,
        ...(job.personality ? { personality: job.personality, difficulty: job.difficulty } : {}),
      }),
    });
    if (!res.ok) throw new Error(`gateway ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return Buffer.from(await res.arrayBuffer());
  }
  const response = await client!.audio.speech.create({
    model: MODEL,
    voice: resolveOpenAiVoice(job.gender),
    input: job.input,
    response_format: 'mp3',
    ...(job.personality ? { instructions: ttsInstructions(job.personality, job.difficulty) } : {}),
  });
  return Buffer.from(await response.arrayBuffer());
}

async function main(): Promise<void> {
  const jobs = buildJobs();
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
      console.log(`ok   ${job.lang}/${job.gender}/${job.file}`);
      await new Promise((r) => setTimeout(r, delayMs));
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${job.lang}/${job.gender}/${job.file}: ${(error as Error).message}`);
    }
  }

  console.log(`\nDone: ${written} written, ${skipped} skipped, ${failed} failed (of ${jobs.length}).`);
  if (failed > 0) process.exit(1);
}

void main();
