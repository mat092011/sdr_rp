/**
 * Write the gateway's prompt contract to a file, for running the prompts repo's gate offline.
 *
 *   bun scripts/export-prompt-contract.ts [outFile]
 *
 * This is a **local convenience only**. Nothing commits its output and no workflow runs it: CI
 * and the deploy pipeline read the contract live from `GET /prompt-contract` on the environment
 * being deployed to, which is what removed the cross-repo drift this file used to cause.
 *
 * Use it when you want to gate prompts against a contract that only exists on your working tree
 * and you would rather not run a gateway:
 *
 *   cd sdr_rp         && bun gateway/scripts/export-prompt-contract.ts /tmp/contract.json
 *   cd sdr_rp_prompts && CONTRACT_FILE=/tmp/contract.json bun run check
 *
 * Default output is the sibling checkout's gitignored contract/contract.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
// The payload is built by the route module so the served contract and the exported one cannot
// diverge. It imports only leaf lib modules — no config.ts, whose env validation would exit.
import { buildContractPayload } from '../src/routes/prompt-contract.js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');
const DEFAULT_OUT = resolve(REPO_ROOT, '..', 'sdr_rp_prompts', 'contract', 'contract.json');

const outFile = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_OUT;
const payload = buildContractPayload();

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

const keyCount = payload.promptKeys.length + payload.aiPromptKeys.length;
console.log(
  `✓ contract v${payload.contractVersion} (${payload.contractHash}) — ${keyCount} keys ` +
    `(${payload.promptKeys.length} train, ${payload.aiPromptKeys.length} ai) -> ${outFile}`,
);
