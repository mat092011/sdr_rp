/**
 * train-eval: generate the pre-recorded Train audio packs (openers + fillers) through the
 * gateway's POST /ai/tts, one pack per TTS engine.
 *
 * This is a standalone Node script (NOT a page-context `agent-browser eval` snippet like the
 * other scripts here) — it logs in over HTTP with the dedicated test user and drives /ai/tts
 * directly. Run with node (or bun):
 *
 *   node .agents/skills/train-eval/scripts/generate-assets.mjs
 *
 * Auth: Better Auth is cookie-only (no bearer token). The script POSTs the test creds from
 * config.local.json to /api/auth/sign-in/email, captures the __Secure-*.session_token cookie,
 * and sends it as `Cookie:` on every /ai/tts call. On staging the gateway also sits behind
 * Caddy HTTP basic-auth, sent as a *separate* `Authorization: Basic` header (it does not
 * conflict with the cookie).
 *
 * The engine that voices the clips is whatever `AI_TTS_PROVIDER` the TARGET GATEWAY runs — the
 * script only labels the output folder from ENGINE. They MUST match, so ENGINE is required and
 * there is no default. Confirm the target's engine first (a Cartesia gateway answers male:en
 * far faster than female:ru, which it routes to the OpenAI fallback; an OpenAI gateway answers
 * both at the same ~1 s floor). To fill both packs against one staging box, temporarily flip
 * `AI_TTS_PROVIDER` on the server, regenerate, then flip back.
 *
 * Output: <repo>/gateway/assets/openers/<engine>/<lang>/<gender>.mp3 and
 *         <repo>/gateway/assets/fillers/<engine>/<lang>/<gender>/<bucket>-<variant>.mp3,
 * served by GET /ai/opener and GET /ai/filler (gateway/src/routes/ai/train-assets.ts).
 *
 * Env (all optional except ENGINE):
 *   ENGINE    cartesia | openai   (REQUIRED — output folder label; must match the gateway)
 *   GATEWAY   gateway base URL     (default https://api-staging.neurobound.tech)
 *   BASIC     Caddy basic-auth     (default user:neurobound123; set "" to disable, e.g. prod/local)
 *   WHICH     openers | fillers | both   (default both)
 *   FORCE     set to any value to overwrite existing files (default: skip existing)
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(scriptDir, '../../../..'); // scripts → train-eval → skills → .agents → repo
const ASSETS = resolve(REPO, 'gateway/assets');
const CONFIG_LOCAL = resolve(scriptDir, '../config.local.json');

const ENGINE = process.env.ENGINE;
const GATEWAY = (process.env.GATEWAY || 'https://api-staging.neurobound.tech').replace(/\/$/, '');
// Better Auth's sign-in endpoint enforces a CSRF Origin check against trustedOrigins
// ([CORS_ORIGIN, FRONTEND_URL] = the frontend). Default it to the gateway host with a leading
// api-/api. stripped (api-staging.neurobound.tech → staging.neurobound.tech); override for
// local (ORIGIN=http://localhost:5173). /ai/tts itself needs no Origin.
const ORIGIN = process.env.ORIGIN || (() => {
  const u = new URL(GATEWAY);
  u.host = u.host.replace(/^api[-.]/, '');
  return u.origin;
})();
const BASIC = process.env.BASIC ?? 'user:neurobound123';
const WHICH = process.env.WHICH || 'both';
const FORCE = !!process.env.FORCE;
const DELAY_MS = 1300; // /ai/tts is rate-limited to 40/min; call latency ~2 s → well under the cap

if (ENGINE !== 'cartesia' && ENGINE !== 'openai') {
  console.error('ENGINE is required and must be "cartesia" or "openai" (it labels the output folder and MUST match the target gateway\'s AI_TTS_PROVIDER).');
  process.exit(2);
}

const LANGS = ['en', 'de', 'ru', 'uk'];
const GENDERS = ['female', 'male'];

// --- Voice-input data. Keep in sync with the canonical repo sources: ---
// openers  → frontend/src/features/train/openers.ts (OPENER_IDENTITY) + gateway/scripts/generate-openers.ts
// fillers  → gateway/scripts/generate-fillers.ts (PHRASES, BUCKET_WARMTH)
const IDENTITY = {
  en: { male: 'Hello, this is James.', female: 'Hi, this is Sarah.' },
  de: { male: 'Hallo, hier ist Lukas.', female: 'Hallo, hier Anna.' },
  ru: { male: 'Алло, Дмитрий слушает.', female: 'Да, Елена у телефона.' },
  uk: { male: 'Алло, Олександр слухає.', female: 'Алло, слухаю.' },
};
// Cyrillic forms use a doubled vowel + period, not a bare "…": ultra-short interjections like
// "Хм…" render as ~0.12 s near-silence under some warmth instructions (gpt-4o-mini-tts quirk).
const PHRASES = {
  en: ['Hmm…', 'Mm-hm.', 'So…'],
  de: ['Hm…', 'Mhm.', 'Also…'],
  ru: ['Хм-м.', 'Мм-м.', 'Так.'],
  uk: ['Хм-м.', 'Мм-м.', 'Ну.'],
};
const BUCKET_WARMTH = { cold: 1, neutral: 5, warm: 9 };
const BUCKETS = Object.keys(BUCKET_WARMTH);

// --- auth ---
const creds = JSON.parse(readFileSync(CONFIG_LOCAL, 'utf8')).credentials;
if (!creds || !creds.email || !creds.password) {
  console.error(`No credentials in ${CONFIG_LOCAL} (need { credentials: { email, password } }).`);
  process.exit(2);
}
const basicHeader = BASIC ? 'Basic ' + Buffer.from(BASIC).toString('base64') : null;
const withBasic = (headers = {}) => (basicHeader ? { ...headers, Authorization: basicHeader } : headers);

let cookie = '';
async function login() {
  const res = await fetch(`${GATEWAY}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: withBasic({ 'Content-Type': 'application/json', Origin: ORIGIN }),
    body: JSON.stringify({ email: creds.email, password: creds.password }),
  });
  if (!res.ok) throw new Error(`login ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  cookie = set.map((c) => c.split(';')[0]).join('; ');
  if (!cookie.includes('session_token')) throw new Error('login ok but no session_token cookie returned');
  console.log(`logged in as ${creds.email}`);
}

async function tts(body, retry = true) {
  const res = await fetch(`${GATEWAY}/ai/tts`, {
    method: 'POST',
    headers: withBasic({ 'Content-Type': 'application/json', Cookie: cookie }),
    body: JSON.stringify(body),
  });
  if (res.status === 401 && retry) {
    await login();
    return tts(body, false);
  }
  if (!res.ok) throw new Error(`tts ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return Buffer.from(await res.arrayBuffer());
}

// --- jobs ---
function openerJobs() {
  const jobs = [];
  for (const lang of LANGS)
    for (const gender of GENDERS)
      jobs.push({
        kind: 'openers',
        dir: resolve(ASSETS, 'openers', ENGINE, lang),
        file: `${gender}.mp3`,
        body: { text: IDENTITY[lang][gender], language: lang, gender },
      });
  return jobs;
}
function fillerJobs() {
  const jobs = [];
  for (const lang of LANGS)
    for (const gender of GENDERS)
      for (const bucket of BUCKETS)
        PHRASES[lang].forEach((text, i) =>
          jobs.push({
            kind: 'fillers',
            dir: resolve(ASSETS, 'fillers', ENGINE, lang, gender),
            file: `${bucket}-${i + 1}.mp3`,
            body: { text, language: lang, gender, warmth: BUCKET_WARMTH[bucket] },
          }),
        );
  return jobs;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const jobs = [
    ...(WHICH === 'both' || WHICH === 'openers' ? openerJobs() : []),
    ...(WHICH === 'both' || WHICH === 'fillers' ? fillerJobs() : []),
  ];
  console.log(`Engine=${ENGINE} · gateway=${GATEWAY} · which=${WHICH} · jobs=${jobs.length} · force=${FORCE}`);
  await login();
  let written = 0, skipped = 0, failed = 0;
  for (const job of jobs) {
    const path = resolve(job.dir, job.file);
    const rel = `${job.kind}/${ENGINE}/${path.split(`/${ENGINE}/`)[1]}`;
    if (!FORCE && existsSync(path)) { skipped++; continue; }
    try {
      const buf = await tts(job.body);
      mkdirSync(job.dir, { recursive: true });
      writeFileSync(path, buf);
      written++;
      console.log(`ok   ${rel}  (${buf.length}b)`);
      await sleep(DELAY_MS);
    } catch (e) {
      failed++;
      console.error(`FAIL ${rel}: ${e.message}`);
    }
  }
  console.log(`\nDone: ${written} written, ${skipped} skipped, ${failed} failed (of ${jobs.length}).`);
  console.log('Tip: after generating, spot-check for clipped clips (any .mp3 under ~6 KB / ~0.4 s) and re-roll with a fuller phrase.');
  process.exit(failed ? 1 : 0);
}
main();
