import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import bundled from '../prompts/baseline.json';
import { validatePromptBundle } from '../lib/prompt-contract.js';
import { INVALID_PROMPT_CHARS, MAX_AI_PROMPT, MAX_TRAIN_PROMPT } from '../lib/prompt-validation.js';
import { logger } from '../lib/logger.js';

/**
 * Prompts are served from memory and reloaded out of band, so they can ship without an app deploy.
 *
 * Two layers:
 *   - src/prompts/baseline.json, compiled into the build, is the floor. Local dev, tests and
 *     a freshly provisioned server all work with no directory present. It is generated from the
 *     sdr_rp_prompts repo and refreshed by CI — never hand-edited.
 *   - `PROMPTS_DIR`, when set, overlays it. That is what the prompt-deploy pipeline swaps.
 *
 * Disk is touched once at boot and once per SIGHUP — never per request. Reads below are property
 * lookups on a frozen object.
 */

export interface PromptMeta {
  kind: 'train' | 'ai';
  category: string;
  description: string;
}

export interface PromptBundle {
  /** Release tag of the prompts repo this bundle was built from. */
  version: string;
  /**
   * Contract fingerprint the prompts repo's gate validated this artifact against. Stamped at
   * deploy time and read by the server's pre-flight before the symlink swap; the loader does not
   * trust it — it re-validates the content against the contract this binary compiled.
   */
  contractHash?: string;
  generatedAt: string;
  train: Record<string, string>;
  ai: Record<string, string>;
  meta: Record<string, PromptMeta>;
}

export type PromptsSource = 'bundled' | 'dir';

export interface LoadResult {
  ok: boolean;
  version: string;
  source: PromptsSource;
  errors?: string[];
  at: string;
}

const LIMITS = {
  maxTrain: MAX_TRAIN_PROMPT,
  maxAi: MAX_AI_PROMPT,
  invalidChars: INVALID_PROMPT_CHARS,
};

let active: PromptBundle = bundled as PromptBundle;
let source: PromptsSource = 'bundled';
let lastLoad: LoadResult = {
  ok: true,
  version: bundled.version,
  source: 'bundled',
  at: new Date().toISOString(),
};

/**
 * Read, validate and (only if valid) activate the artifact in `dir`.
 *
 * Prompts now deploy independently of the code that renders them, so an artifact can arrive that
 * asks for input this binary never supplies — precisely the failure that made the coach model
 * refuse with `insufficient_input`. Validating against the *compiled* contract and refusing to
 * swap on error means a bad artifact is a no-op with a loud log, not an outage. This is the last
 * line; the prompts repo's CI gate is the first.
 */
export function loadPrompts(dir: string | undefined): LoadResult {
  const at = new Date().toISOString();

  if (!dir) {
    active = bundled as PromptBundle;
    source = 'bundled';
    lastLoad = { ok: true, version: bundled.version, source: 'bundled', at };
    return lastLoad;
  }

  let candidate: PromptBundle;
  try {
    candidate = JSON.parse(readFileSync(join(dir, 'prompts.json'), 'utf8')) as PromptBundle;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    lastLoad = { ok: false, version: active.version, source, errors: [message], at };
    logger.error({ dir, err: message }, 'prompts: artifact unreadable — keeping current prompts');
    return lastLoad;
  }

  const errors = validatePromptBundle({ ...candidate.train, ...candidate.ai }, LIMITS);
  if (errors.length > 0) {
    lastLoad = { ok: false, version: active.version, source, errors, at };
    logger.error(
      { dir, candidateVersion: candidate.version, activeVersion: active.version, errors },
      'prompts: artifact rejected by the contract — keeping current prompts',
    );
    return lastLoad;
  }

  active = Object.freeze(candidate);
  source = 'dir';
  lastLoad = { ok: true, version: candidate.version, source: 'dir', at };
  logger.info({ dir, version: candidate.version }, 'prompts: loaded');
  return lastLoad;
}

export function getTrainPrompts(): Record<string, string> {
  return active.train;
}

export function getAiPrompts(): Record<string, string> {
  return active.ai;
}

export function listPromptMeta(): PromptBundle['meta'] {
  return active.meta;
}

export function getPromptsVersion(): string {
  return active.version;
}

/** When the active bundle was built. Stands in for the old per-row `updated_at`. */
export function getPromptsGeneratedAt(): string {
  return active.generatedAt;
}

export function getPromptsSource(): PromptsSource {
  return source;
}

export function getLastLoad(): LoadResult {
  return lastLoad;
}
