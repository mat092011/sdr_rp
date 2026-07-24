import { expect, test } from 'bun:test';
import {
  resolveNextStep,
  stepByOrder,
  evaluateBranch,
  statusForStep,
  isHumanRequiredStep,
} from '../src/services/sequence-engine.service.js';
import type { SequenceStep, BranchStepConfig } from '../src/types/index.js';

function step(order: number, type: SequenceStep['stepType'], config: Record<string, unknown> = {}): SequenceStep {
  return {
    id: `s${order}`,
    tenantId: 't',
    agentId: 'a',
    stepOrder: order,
    stepType: type,
    config,
    createdAt: '',
    updatedAt: '',
  };
}

const steps = [step(30, 'email', { emailNumber: 2 }), step(10, 'research'), step(20, 'wait', { delayDays: 3 })];

test('resolveNextStep(null) returns the lowest-ordered step regardless of array order', () => {
  expect(resolveNextStep(steps, null)?.stepOrder).toBe(10);
});

test('resolveNextStep returns the next step strictly greater than fromOrder', () => {
  expect(resolveNextStep(steps, 10)?.stepOrder).toBe(20);
  expect(resolveNextStep(steps, 20)?.stepOrder).toBe(30);
});

test('resolveNextStep returns null at the end of the sequence', () => {
  expect(resolveNextStep(steps, 30)).toBeNull();
  expect(resolveNextStep([], null)).toBeNull();
});

test('stepByOrder finds by step_order', () => {
  expect(stepByOrder(steps, 20)?.stepType).toBe('wait');
  expect(stepByOrder(steps, 99)).toBeNull();
});

test('statusForStep maps step type to lead status', () => {
  expect(statusForStep(step(1, 'research'))).toBe('blocked_research');
  expect(statusForStep(step(1, 'wait'))).toBe('waiting');
  expect(statusForStep(step(1, 'email'))).toBe('active');
  expect(statusForStep(step(1, 'call'))).toBe('active');
  expect(statusForStep(null)).toBe('completed');
});

test('isHumanRequiredStep is true only for call steps', () => {
  expect(isHumanRequiredStep(step(1, 'call'))).toBe(true);
  expect(isHumanRequiredStep(step(1, 'email'))).toBe(false);
});

test('evaluateBranch: first matching condition wins', () => {
  const cfg: BranchStepConfig = {
    conditions: [
      { signal: 'replied', targetStepOrder: 100 },
      { signal: 'no_response', targetStepOrder: 200 },
    ],
    defaultTargetStepOrder: 999,
  };
  expect(evaluateBranch(cfg, 'replied')).toBe(100);
  expect(evaluateBranch(cfg, 'no_response')).toBe(200);
});

test('evaluateBranch: falls back to default, then null', () => {
  const withDefault: BranchStepConfig = { conditions: [{ signal: 'clicked', targetStepOrder: 5 }], defaultTargetStepOrder: 7 };
  expect(evaluateBranch(withDefault, 'opened')).toBe(7);

  const noDefault: BranchStepConfig = { conditions: [{ signal: 'clicked', targetStepOrder: 5 }] };
  expect(evaluateBranch(noDefault, 'opened')).toBeNull();
});
