/**
 * Pre-generate the Train opener-audio clips (pre-recorded openers, 2026-07-29).
 *
 * Run from the gateway/ dir so .env resolves:
 *   bun run generate-openers            (skips files that already exist)
 *   bun run generate-openers -- --force (regenerate everything)
 *
 * Modes mirror generate-fillers.ts:
 *   - Direct OpenAI (default): needs AI_OPENAI_API_KEY (or legacy OPENAI_API_KEY) → `openai/` folder.
 *   - Via a running gateway: FILLER_GATEWAY_URL + FILLER_GATEWAY_JWT POST /ai/tts { language, gender };
 *     the engine folder is taken from this script's AI_TTS_PROVIDER (must match the target gateway).
 *
 * Output: gateway/assets/openers/<engine>/<lang>/<gender>.mp3, served by GET /ai/opener (train-assets.ts).
 * The opener uses a fixed native name per (language × gender) so the clip pronounces it correctly and the
 * line is idiomatic (not a calque). Tone is neutral — the persona's personality kicks in from turn 1.
 *
 * NOTE: keep IDENTITY below in sync with the frontend source of truth,
 * frontend/src/features/train/openers.ts (OPENER_IDENTITY). Same fixed names + lines are used there to seed
 * the transcript, so both must match or the spoken opener won't match the on-screen bubble.
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import OpenAI from 'openai';
import { config } from '../src/config.js';
import { resolveOpenAiVoice, type Gender } from '../src/services/ai/tts-voices.js';

const MODEL = config.AI_TTS_MODEL;
const LANGS = ['en', 'de', 'ru', 'uk'] as const;
const GENDERS: Gender[] = ['female', 'male'];

const IDENTITY: Record<(typeof LANGS)[number], Record<Gender, string>> = {
  en: { male: 'Hello, this is James.', female: 'Hi, this is Sarah.' },
  de: { male: 'Hallo, hier ist Lukas.', female: 'Hallo, hier Anna.' },
  ru: { male: 'Алло, Дмитрий слушает.', female: 'Да, Елена у телефона.' },
  uk: { male: 'Алло, Олександр слухає.', female: 'Алло, слухаю.' },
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

const engine = gatewayUrl ? config.AI_TTS_PROVIDER : 'openai';
const scriptDir = dirname(fileURLToPath(import.meta.url));
const outRoot = resolve(scriptDir, '../assets/openers', engine);
const client = gatewayUrl ? null : new OpenAI({ apiKey: apiKey! });
const delayMs = gatewayUrl ? 1600 : 250;

async function synthesize(lang: (typeof LANGS)[number], gender: Gender): Promise<Buffer> {
  const text = IDENTITY[lang][gender];
  if (gatewayUrl) {
    const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${gatewayJwt}` },
      body: JSON.stringify({ text, language: lang, gender }),
    });
    if (!res.ok) throw new Error(`gateway ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return Buffer.from(await res.arrayBuffer());
  }
  const response = await client!.audio.speech.create({
    model: MODEL,
    voice: resolveOpenAiVoice(gender),
    input: text,
    response_format: 'mp3',
  });
  return Buffer.from(await response.arrayBuffer());
}

async function main(): Promise<void> {
  console.log(`Engine: ${engine} (${gatewayUrl ? 'gateway' : 'direct-OpenAI'} mode) → ${outRoot}`);
  let written = 0;
  let skipped = 0;
  let failed = 0;

  for (const lang of LANGS) {
    for (const gender of GENDERS) {
      const dir = resolve(outRoot, lang);
      mkdirSync(dir, { recursive: true });
      const path = resolve(dir, `${gender}.mp3`);
      if (!force && existsSync(path)) {
        skipped += 1;
        continue;
      }
      try {
        writeFileSync(path, await synthesize(lang, gender));
        written += 1;
        console.log(`ok   ${engine}/${lang}/${gender}.mp3`);
        await new Promise((r) => setTimeout(r, delayMs));
      } catch (error) {
        failed += 1;
        console.error(`FAIL ${engine}/${lang}/${gender}.mp3: ${(error as Error).message}`);
      }
    }
  }

  console.log(`\nDone: ${written} written, ${skipped} skipped, ${failed} failed (of ${LANGS.length * GENDERS.length}).`);
  if (failed > 0) process.exit(1);
}

void main();
