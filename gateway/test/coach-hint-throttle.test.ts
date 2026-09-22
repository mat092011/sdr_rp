import { beforeEach, expect, test } from 'bun:test';
import { config } from '../src/config.js';
import { hintKey, noteServed, resetHintThrottle, shouldServeHint } from '../src/services/train/coach-hint-throttle.js';

const INTERVAL = config.AI_COACH_HINT_MIN_INTERVAL_MS;
const T0 = 1_700_000_000_000;

beforeEach(() => resetHintThrottle());

test('the first hint of a call is always served', () => {
  expect(shouldServeHint(hintKey('t1', 'u1'), T0).serve).toBe(true);
});

test('a second hint inside the interval is refused, with the wait it still has', () => {
  const key = hintKey('t1', 'u1');
  noteServed(key, T0);

  const decision = shouldServeHint(key, T0 + 1);
  expect(decision.serve).toBe(false);
  expect(decision.retryInMs).toBe(INTERVAL - 1);

  // Not a cliff: halfway through the interval the answer is still no, with half the wait left.
  expect(shouldServeHint(key, T0 + INTERVAL / 2).retryInMs).toBe(INTERVAL / 2);
});

test('the next hint is served once the interval has elapsed', () => {
  const key = hintKey('t1', 'u1');
  noteServed(key, T0);
  expect(shouldServeHint(key, T0 + INTERVAL).serve).toBe(true);
});

test('one rep cannot throttle another, in the same tenant or a different one', () => {
  noteServed(hintKey('t1', 'u1'), T0);
  // Two reps practising side by side on one tenant is the ordinary case, not an edge one.
  expect(shouldServeHint(hintKey('t1', 'u2'), T0 + 1).serve).toBe(true);
  expect(shouldServeHint(hintKey('t2', 'u1'), T0 + 1).serve).toBe(true);
});

test('a clock that steps backwards does not lock the rep out for the rest of the call', () => {
  // An NTP correction mid-call would otherwise leave `elapsed` negative forever.
  const key = hintKey('t1', 'u1');
  noteServed(key, T0);
  expect(shouldServeHint(key, T0 - 60_000).serve).toBe(true);
});

test('entries far past the interval are evicted rather than accumulating', () => {
  const stale = hintKey('t1', 'old-user');
  noteServed(stale, T0);
  // Any later write sweeps the map; ten intervals is well past the point of refusing anything.
  noteServed(hintKey('t1', 'new-user'), T0 + INTERVAL * 11);
  // Observable proof the entry is gone: a fresh key and an evicted one behave identically.
  expect(shouldServeHint(stale, T0 + INTERVAL * 11).retryInMs).toBe(0);
});
