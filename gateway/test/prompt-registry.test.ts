import { describe, expect, it } from 'bun:test';
import { AI_PROMPT_KEYS } from '../src/services/ai-prompts.service.js';
import {
  PROMPT_REGISTRY,
  promptUsage,
  unusedPromptKeys,
  undeclaredPromptKeys,
  unregisteredPromptKeys,
  unsuppliedPlaceholders,
} from '../src/services/prompt-registry.js';

describe('prompt registry completeness', () => {
  // The guard that keeps a hand-maintained registry honest. Adding a prompt key
  // without declaring its consumer is how dead editable controls get created.
  it('declares every editable prompt key', () => {
    expect(unregisteredPromptKeys()).toEqual([]);
  });

  it('declares nothing that is no longer a real key', () => {
    expect(undeclaredPromptKeys()).toEqual([]);
  });

  it('has no key that no route reads', () => {
    expect(unusedPromptKeys()).toEqual([]);
  });

  it('has one entry per key, with no duplicates', () => {
    const keys = PROMPT_REGISTRY.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(AI_PROMPT_KEYS.length);
  });

  it('gives every entry at least one route', () => {
    for (const entry of PROMPT_REGISTRY) {
      expect(entry.routes.length).toBeGreaterThan(0);
    }
  });
});

describe('promptUsage', () => {
  it('reports the consuming route', () => {
    expect(promptUsage('sequences_system')?.routes).toEqual(['POST /ai/sequences']);
  });

  it('reports the placeholders a route supplies', () => {
    expect(promptUsage('sequences_user_template')?.placeholders).toContain('sequenceLength');
    expect(promptUsage('generate_user_template')?.placeholders).toContain('frameworkInstruction');
  });

  // These are the keys a grep cannot find, which is the reason the registry
  // exists rather than being generated from source.
  it('covers dynamically composed keys', () => {
    expect(promptUsage('generate_framework_a')?.routes.length).toBeGreaterThan(0);
    expect(promptUsage('generate_framework_d')?.note).toContain('dynamically');
    expect(promptUsage('coach_pillars_cold_call')?.routes.length).toBeGreaterThan(0);
  });

  it('returns undefined for an unknown key', () => {
    expect(promptUsage('not_a_prompt')).toBeUndefined();
  });
});

describe('unsuppliedPlaceholders', () => {
  it('flags a placeholder no route provides', () => {
    // The real instance of this shape: {{tenantContext}} sat in a prompt whose route never
    // supplied it, so the section silently rendered empty. That one is supplied now, so the
    // check uses a token the contract genuinely does not declare.
    expect(unsuppliedPlaceholders('generate_user_template', 'Hello {{context}} and {{prospectName}}')).toEqual([
      'prospectName',
    ]);
  });

  it('accepts the placeholders the contract declares', () => {
    // Derived from PROMPT_CONTRACT, so a var added there needs no second edit here.
    expect(
      unsuppliedPlaceholders('research_system', 'Today is {{today}}, researching for {{tenantContext}}'),
    ).toEqual([]);
  });

  it('accepts a prompt using only supplied placeholders', () => {
    expect(unsuppliedPlaceholders('sequences_user_template', '{{context}} then {{sequenceLength}}')).toEqual([]);
  });

  it('deduplicates repeated placeholders', () => {
    expect(unsuppliedPlaceholders('assistant_system', '{{foo}} {{foo}}')).toEqual(['foo']);
  });

  it('returns nothing for a prompt with no placeholders', () => {
    expect(unsuppliedPlaceholders('assistant_system', 'plain text')).toEqual([]);
  });

  it('treats an unknown key as supplying nothing', () => {
    expect(unsuppliedPlaceholders('not_a_prompt', '{{x}}')).toEqual(['x']);
  });
});
