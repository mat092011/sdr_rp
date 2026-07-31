/**
 * Serialise the gateway's prompt contract for the sdr_rp_prompts repo's CI gate.
 *
 * The prompts live in a different repo and cannot import TypeScript from here, so the contract
 * crosses the boundary as JSON. Run this whenever prompt-contract.ts changes; the committed
 * contract.json is what the gate validates against.
 *
 *   bun scripts/export-prompt-contract.ts [outFile]
 *
 * Default output: ../sdr_rp_prompts/contract/contract.json (sibling checkout).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { PROMPT_CONTRACT, promptContractHash } from '../src/lib/prompt-contract.js';
import {
  INVALID_PROMPT_CHARS,
  MAX_AI_PROMPT,
  MAX_TRAIN_PROMPT,
} from '../src/lib/prompt-validation.js';
// Imported from the leaf key module, not the services: those pull in global-prompts -> logger ->
// config, whose env validation exits the process. This script must run in CI with no .env at all.
import { AI_PROMPT_CATEGORIES, AI_PROMPT_KEYS, PROMPT_KEYS } from '../src/lib/prompt-keys.js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');
const DEFAULT_OUT = resolve(REPO_ROOT, '..', 'sdr_rp_prompts', 'contract', 'contract.json');

const outFile = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_OUT;

// Bumped by hand when the *shape* of this file changes, so the prompts repo can fail loudly on a
// format it does not understand rather than silently validating nothing.
const CONTRACT_VERSION = 1;

const payload = {
  contractVersion: CONTRACT_VERSION,
  // Travels into the artifact via build.ts and is checked against the live gateway at deploy time.
  contractHash: promptContractHash(),
  generatedAt: new Date().toISOString(),
  promptKeys: PROMPT_KEYS,
  aiPromptKeys: AI_PROMPT_KEYS,
  aiPromptCategories: AI_PROMPT_CATEGORIES,
  limits: { MAX_TRAIN_PROMPT, MAX_AI_PROMPT },
  invalidCharsRegex: INVALID_PROMPT_CHARS.source,
  contract: PROMPT_CONTRACT,
};

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

const keyCount = PROMPT_KEYS.length + AI_PROMPT_KEYS.length;
console.log(
  `✓ contract v${CONTRACT_VERSION} (${promptContractHash()}) — ${keyCount} keys (${PROMPT_KEYS.length} train, ${AI_PROMPT_KEYS.length} ai) -> ${outFile}`,
);
