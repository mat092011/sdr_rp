import { expect, test } from 'bun:test';
import { buildContractPayload, CONTRACT_VERSION } from '../src/routes/prompt-contract.js';
import { promptContractHash } from '../src/lib/prompt-contract.js';
import { AI_PROMPT_KEYS, PROMPT_KEYS } from '../src/lib/prompt-keys.js';

/**
 * `GET /prompt-contract` serves buildContractPayload() verbatim, and the prompts repo's CI gate
 * reads it over HTTP to validate every prompt against it. That makes the payload a cross-repo
 * interface: dropping a field here fails nothing in this repo — it makes the gate over there
 * validate nothing, or crash mid-release.
 *
 * `contractVersion` exists so a shape change fails loudly on the far side instead. Bump it
 * whenever a field is removed or renamed, and update test/contract.test.ts in the prompts repo.
 *
 * These assert the payload directly rather than driving the route through `app.inject`. The route
 * body is a single `reply.send(buildContractPayload())`, so the shape is the whole risk; keeping
 * the suite free of server instances also keeps it in line with the repo rule that gateway tests
 * exercise pure helpers. Route registration lives in server.ts, its public-path entry in
 * auth.plugin.ts.
 */
const payload = buildContractPayload();

test('the payload carries every field the gate consumes', () => {
  expect(Object.keys(payload).sort()).toEqual([
    'aiPromptCategories',
    'aiPromptKeys',
    'contract',
    'contractHash',
    'contractVersion',
    'invalidCharsRegex',
    'limits',
    'promptKeys',
  ]);

  expect(payload.contractVersion).toBe(CONTRACT_VERSION);
  expect(payload.promptKeys).toEqual(PROMPT_KEYS);
  expect(payload.aiPromptKeys).toEqual(AI_PROMPT_KEYS);
  expect(payload.limits.MAX_TRAIN_PROMPT).toBeGreaterThan(0);
  expect(payload.limits.MAX_AI_PROMPT).toBeGreaterThan(0);
  // Crosses the wire as a string and is rebuilt with `new RegExp` on the far side.
  expect(new RegExp(payload.invalidCharsRegex)).toBeInstanceOf(RegExp);
});

test('the live coach hint is published under its post-Realtime name', () => {
  // A key-level rename is the one contract change the vars/requiredVars superset cannot absorb: the
  // loader rejects a whole artifact that still carries `realtime_coach_hint`, and the prompts repo's
  // gate rejects one that does not. Naming both sides here is what makes a half-finished rename a
  // red test rather than a rejected artifact in production.
  expect(payload.promptKeys).toContain('coach_hint');
  expect(payload.promptKeys).not.toContain('realtime_coach_hint');
  expect(payload.contract.coach_hint).toEqual({
    kind: 'train',
    vars: ['hintLanguage', 'callType'],
    requiredVars: ['callType'],
  });
});

// The deploy stamps this into the artifact and the server pre-flights it against /health before
// swapping. If the two ever disagreed, every prompt release would be refused.
test('contractHash matches the one /health reports', () => {
  expect(payload.contractHash).toBe(promptContractHash());
});

test('the payload survives a JSON round trip intact', () => {
  // The gate parses this from the wire, so anything that does not serialise — a RegExp, a Set,
  // undefined — would silently arrive as null or vanish. This is also what the offline exporter
  // (export-prompt-contract.ts) writes, so the two paths cannot diverge.
  expect(JSON.parse(JSON.stringify(payload))).toEqual(payload);
});

test('every key has vars and requiredVars the gate can read', () => {
  const bad: string[] = [];
  for (const key of [...PROMPT_KEYS, ...AI_PROMPT_KEYS]) {
    const entry = payload.contract[key as keyof typeof payload.contract] as
      | { vars?: readonly string[]; requiredVars?: readonly string[] }
      | undefined;
    if (!entry) {
      bad.push(`${key}: missing from the served contract`);
      continue;
    }
    if (!Array.isArray(entry.vars)) bad.push(`${key}: vars is not an array`);
    if (!Array.isArray(entry.requiredVars)) bad.push(`${key}: requiredVars is not an array`);
    // requiredVars ⊆ vars, or the gate's two placeholder rules contradict each other and no
    // prompt can satisfy both.
    const orphan = (entry.requiredVars ?? []).filter((v) => !(entry.vars ?? []).includes(v));
    if (orphan.length) bad.push(`${key}: requiredVars ${orphan.join(', ')} not in vars`);
  }
  expect(bad).toEqual([]);
});
