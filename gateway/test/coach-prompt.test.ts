import { expect, test } from 'bun:test';
import { buildCoachSystemPrompt, buildCoachContext } from '../src/routes/ai/coach.js';

// Mirrors the shape of the production coach_system rubric that triggered the bug: it uses
// {{placeholders}} the route used to send raw, so the model saw literal {{context}} and refused.
const RICH_COACH_SYSTEM = `You are an expert B2B sales coach evaluating a simulated sales call.
INPUTS NOTE: {{prospectName}}, {{prospectTitle}}, and {{prospectCompany}} mirror the config. {{finalWarmth}} is warmth. {{difficulty}} is difficulty.
=== STEP 0 - PARSE CONTEXT ===
Before scoring, extract from {{context}}: SIGNALS, PAIN_POINTS, PROOF_POINTS, INCUMBENT, PRIOR_COMMITMENTS.
=== STEP 1 ===
Call type: {{callType}}`;

test('buildCoachSystemPrompt fills every placeholder — no literal {{token}} leaks', () => {
  const out = buildCoachSystemPrompt(RICH_COACH_SYSTEM, {
    callType: 'cold_call',
    finalWarmth: 7,
    difficulty: 3,
    persona: { name: 'Dana Reyes', title: 'VP Eng', company: 'Acme' },
    campaignContext: { painPoints: ['legacy tooling', 'slow onboarding'] },
  });
  expect(out).not.toContain('{{'); // the exact regression: raw prompt leaked literal placeholders
  expect(out).toContain('Dana Reyes');
  expect(out).toContain('cold_call');
  expect(out).toContain('brutal'); // difficulty 3 -> brutal
  expect(out).toContain('PAIN_POINTS: legacy tooling; slow onboarding');
});

test('buildCoachSystemPrompt leaves a placeholder-free (seed) prompt unchanged', () => {
  const seed = 'You are an expert B2B sales coach analyzing a sales call recording. Return structured JSON only.';
  expect(buildCoachSystemPrompt(seed, { callType: 'discovery', finalWarmth: 5 })).toBe(seed);
});

test('buildCoachSystemPrompt falls back to a default when coach_system is missing', () => {
  const out = buildCoachSystemPrompt(undefined, { callType: 'demo', finalWarmth: 5 });
  expect(out).toContain('expert B2B sales coach');
});

test('buildCoachContext never returns empty — no campaign context yields an explicit note', () => {
  expect(buildCoachContext(undefined)).toContain('No external prospect-research context');
  expect(buildCoachContext({}).length).toBeGreaterThan(0);
});

test('buildCoachContext summarises available campaign context', () => {
  const ctx = buildCoachContext({ productName: 'Bolt', painPoints: ['x'], icp: { industries: ['SaaS'] }, userNotes: 'n' });
  expect(ctx).toContain('PRODUCT: Bolt');
  expect(ctx).toContain('PAIN_POINTS: x');
  expect(ctx).toContain('ICP: SaaS');
  expect(ctx).toContain('NOTES: n');
});
