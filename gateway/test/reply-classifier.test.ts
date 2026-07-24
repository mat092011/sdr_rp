import { expect, test } from 'bun:test';
import { classifyReply, handlingFor } from '../src/services/reply-classifier.service.js';

test('classifies unsubscribe / opt-out', () => {
  expect(classifyReply('Please unsubscribe me from this list')).toBe('unsubscribe');
  expect(classifyReply('take me off your list')).toBe('unsubscribe');
});

test('classifies out-of-office', () => {
  expect(classifyReply('I am out of office until Monday')).toBe('out_of_office');
  expect(classifyReply('On vacation, back next week')).toBe('out_of_office');
});

test('objection wins over the substring "interested" in "not interested"', () => {
  expect(classifyReply('Not interested, thanks')).toBe('objection');
  expect(classifyReply('we already use a competitor')).toBe('objection');
});

test('classifies positive intent', () => {
  expect(classifyReply('This sounds good, send me a time')).toBe('positive');
  expect(classifyReply("Interested — let's talk")).toBe('positive');
});

test('falls through to unclear', () => {
  expect(classifyReply('who is this?')).toBe('unclear');
});

test('handlingFor maps classification to automated action', () => {
  expect(handlingFor('unsubscribe')).toBe('suppressed');
  expect(handlingFor('out_of_office')).toBe('rescheduled');
  expect(handlingFor('positive')).toBe('escalated');
  expect(handlingFor('objection')).toBe('escalated');
  expect(handlingFor('unclear')).toBe('ignored');
});
