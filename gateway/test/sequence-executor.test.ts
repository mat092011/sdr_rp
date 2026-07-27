import { expect, test } from 'bun:test';
import { planStepExecution, isDue, selectEmail } from '../src/services/sequence-executor.service.js';
import { mockSendingProvider } from '../src/services/sending/mock.adapter.js';
import type { SequenceStep, LeadSequenceState, PreSendDecision, SequenceEmail } from '../src/types/index.js';

function step(order: number, type: SequenceStep['stepType'], config: Record<string, unknown> = {}): SequenceStep {
  return { id: `s${order}`, tenantId: 't', agentId: 'a', stepOrder: order, stepType: type, config, createdAt: '', updatedAt: '' };
}
function state(over: Partial<LeadSequenceState> = {}): LeadSequenceState {
  return {
    id: 'st', tenantId: 't', agentId: 'a', leadId: 'l', leadKey: 'k',
    currentStepOrder: 1, status: 'active', nextRunAt: null, pauseReason: null,
    lastResearchRunId: null, createdAt: '', updatedAt: '', ...over,
  };
}
const clean: PreSendDecision = { mustReview: false, matchedTopics: [], verdict: 'clean' };
const blocked: PreSendDecision = { mustReview: true, matchedTopics: ['pricing'], verdict: 'blocked' };

test('planStepExecution: non-email steps', () => {
  expect(planStepExecution(null, 'auto').kind).toBe('complete');
  expect(planStepExecution(step(1, 'research'), 'auto').kind).toBe('run_research');
  expect(planStepExecution(step(1, 'wait'), 'auto').kind).toBe('advance_wait');
  expect(planStepExecution(step(1, 'call'), 'auto').kind).toBe('await_call');
  expect(planStepExecution(step(1, 'branch'), 'auto').kind).toBe('evaluate_branch');
});

test('planStepExecution: cannotDo gate forces review even under auto autonomy', () => {
  const a = planStepExecution(step(1, 'email'), 'auto', blocked);
  expect(a.kind).toBe('draft_pending_review');
  if (a.kind === 'draft_pending_review') expect(a.matchedTopics).toContain('pricing');
});

test('planStepExecution: approval_required holds clean content for review', () => {
  expect(planStepExecution(step(1, 'email'), 'approval_required', clean).kind).toBe('draft_pending_review');
});

test('planStepExecution: auto + clean content sends', () => {
  expect(planStepExecution(step(1, 'email'), 'auto', clean).kind).toBe('send');
});

test('isDue: active and blocked_research are always due; terminal/paused are not', () => {
  const now = new Date('2026-07-24T00:00:00Z');
  expect(isDue(state({ status: 'active' }), now)).toBe(true);
  expect(isDue(state({ status: 'blocked_research' }), now)).toBe(true);
  expect(isDue(state({ status: 'paused_reply' }), now)).toBe(false);
  expect(isDue(state({ status: 'paused_approval' }), now)).toBe(false);
  expect(isDue(state({ status: 'completed' }), now)).toBe(false);
});

test('isDue: waiting is due only once next_run_at has passed', () => {
  const now = new Date('2026-07-24T00:00:00Z');
  expect(isDue(state({ status: 'waiting', nextRunAt: '2026-07-23T00:00:00Z' }), now)).toBe(true);
  expect(isDue(state({ status: 'waiting', nextRunAt: '2026-07-25T00:00:00Z' }), now)).toBe(false);
  expect(isDue(state({ status: 'waiting', nextRunAt: null }), now)).toBe(false);
});

test('selectEmail picks the configured email number', () => {
  const emails: SequenceEmail[] = [
    { email: 1, sendDay: 1, type: 'Problem Email', subject: 'a', body: 'x' },
    { email: 2, sendDay: 3, type: 'Bubble Up', subject: 'b', body: 'y' },
  ];
  expect(selectEmail(emails, step(5, 'email', { emailNumber: 2 }))?.subject).toBe('b');
  expect(selectEmail(emails, step(5, 'email', { emailNumber: 9 }))).toBeNull();
});

test('mock provider returns a deterministic id and parses a loose webhook', async () => {
  const r = await mockSendingProvider.send({
    tenantId: 't', agentId: 'a', leadId: 'l', leadKey: 'k', toEmail: 'x@y.z', subject: 'hey', body: 'b',
  });
  expect(r.status).toBe('sent');
  expect(r.providerMessageId).toContain('mock-a-k-');
  const parsed = mockSendingProvider.parseReplyWebhook({ provider_message_id: 'mid', text: 'hello' });
  expect(parsed).toMatchObject({ provider: 'mock', providerMessageId: 'mid', text: 'hello' });
});
