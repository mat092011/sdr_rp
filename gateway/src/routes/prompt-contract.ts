import type { FastifyInstance } from 'fastify';
import { PROMPT_CONTRACT, promptContractHash } from '../lib/prompt-contract.js';
import { AI_PROMPT_CATEGORIES, AI_PROMPT_KEYS, PROMPT_KEYS } from '../lib/prompt-keys.js';
import { INVALID_PROMPT_CHARS, MAX_AI_PROMPT, MAX_TRAIN_PROMPT } from '../lib/prompt-validation.js';

/**
 * Bumped by hand when the *shape* of this payload changes, so the prompts repo's gate can fail
 * loudly on a format it does not understand rather than silently validating nothing.
 */
export const CONTRACT_VERSION = 1;

/**
 * The prompt contract, served live.
 *
 * The prompts repo cannot import TypeScript from here, so the contract has to cross the repo
 * boundary somehow. It used to cross as a committed `contract.json` kept in sync by a workflow
 * that opened pull requests — which is exactly how the two repos drifted: prompt releases
 * v2026.07.31-7 onward were gated against a contract no deployed gateway ran, and staging
 * silently fell back to its compiled-in baseline.
 *
 * Serving it instead means the gate validates against the contract of the environment it is
 * about to deploy to. There is nothing left to keep in sync, so nothing left to drift.
 *
 * Public, like /health: this is variable *names* and size limits, not prompt text and not
 * credentials. The valuable content — the prompts themselves — stays in the private repo.
 */
export function buildContractPayload() {
  return {
    contractVersion: CONTRACT_VERSION,
    // Identical to /health's promptContractHash. The deploy stamps this into the artifact so
    // the server-side pre-flight can detect an app release that landed mid-deploy.
    contractHash: promptContractHash(),
    promptKeys: PROMPT_KEYS,
    aiPromptKeys: AI_PROMPT_KEYS,
    aiPromptCategories: AI_PROMPT_CATEGORIES,
    limits: { MAX_TRAIN_PROMPT, MAX_AI_PROMPT },
    invalidCharsRegex: INVALID_PROMPT_CHARS.source,
    contract: PROMPT_CONTRACT,
  };
}

export async function promptContractRoutes(fastify: FastifyInstance) {
  fastify.get('/prompt-contract', async (_request, reply) => reply.send(buildContractPayload()));
}
