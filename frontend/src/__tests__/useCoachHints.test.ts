import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useCoachHints, MIN_HINT_INTERVAL_MS, type HintRequest } from '../features/train/useCoachHints';

const coachHint = vi.fn();
vi.mock('../api/gateway', () => ({
  aiApi: {
    coachHint: (...args: unknown[]) => coachHint(...args),
  },
}));

/**
 * The live coach, rebuilt on the HTTP lane (see useCoachHints).
 *
 * The feature this replaces shipped with no tests at all, which is how it spent a quarter behind
 * four gates without anyone noticing it was unreachable. The cases below are the ones that were
 * only ever asserted by reading the code: the interval, the single-flight guard, the toggle acting
 * as a spend control, and — most importantly — a failed hint leaving the call alone.
 */

const request: HintRequest = {
  callType: 'cold_call',
  uiLanguage: 'en',
  transcript: [
    { role: 'rep', content: 'Hi, do you have a minute?' },
    { role: 'prospect', content: 'Barely. What is this about?' },
  ],
};

beforeEach(() => {
  coachHint.mockReset();
  coachHint.mockResolvedValue({ hint: 'Name the problem before the product.' });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useCoachHints', () => {
  it('asks for a hint and appends what comes back', async () => {
    const { result } = renderHook(() => useCoachHints());

    await act(async () => { await result.current.requestHint(request); });

    expect(coachHint).toHaveBeenCalledTimes(1);
    expect(coachHint.mock.calls[0][0]).toMatchObject({ callType: 'cold_call', uiLanguage: 'en' });
    await waitFor(() => expect(result.current.hints).toHaveLength(1));
    expect(result.current.hints[0].text).toBe('Name the problem before the product.');
    expect(result.current.hintCount).toBe(1);
  });

  it('makes no request at all inside the interval', async () => {
    const { result } = renderHook(() => useCoachHints());

    await act(async () => { await result.current.requestHint(request); });
    await act(async () => { await result.current.requestHint(request); });

    // Not "the server refuses it" — the request is never sent, which is the point of the gate.
    expect(coachHint).toHaveBeenCalledTimes(1);
  });

  it('asks again once the interval has passed', async () => {
    const { result } = renderHook(() => useCoachHints());

    await act(async () => { await result.current.requestHint(request); });
    vi.advanceTimersByTime(MIN_HINT_INTERVAL_MS);
    await act(async () => { await result.current.requestHint(request); });

    expect(coachHint).toHaveBeenCalledTimes(2);
  });

  it('does not overlap two requests', async () => {
    let release: (value: { hint: string }) => void = () => {};
    coachHint.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
    const { result } = renderHook(() => useCoachHints());

    // Two exchanges completing back to back: the second must not open a second request while the
    // first is still in the air, because only the newer tip would be worth reading anyway.
    act(() => { void result.current.requestHint(request); });
    vi.advanceTimersByTime(MIN_HINT_INTERVAL_MS);
    act(() => { void result.current.requestHint(request); });
    expect(coachHint).toHaveBeenCalledTimes(1);

    await act(async () => { release({ hint: 'Slow down.' }); });
    await waitFor(() => expect(result.current.hints).toHaveLength(1));
  });

  it('sends nothing while the coach is hidden', async () => {
    const { result } = renderHook(() => useCoachHints());

    act(() => { result.current.setHintsEnabled(false); });
    await act(async () => { await result.current.requestHint(request); });

    // Hiding the panel is a real spend control, not just a display choice.
    expect(coachHint).not.toHaveBeenCalled();
  });

  it('treats a throttled answer as nothing to show, not as an error', async () => {
    coachHint.mockResolvedValueOnce({ hint: null, throttled: true, retryInMs: 5_000 });
    const { result } = renderHook(() => useCoachHints());

    await act(async () => { await result.current.requestHint(request); });

    expect(result.current.hints).toHaveLength(0);
    expect(result.current.hintCount).toBe(0);
  });

  it('swallows a failed request and keeps the hints already on screen', async () => {
    const { result } = renderHook(() => useCoachHints());
    await act(async () => { await result.current.requestHint(request); });
    await waitFor(() => expect(result.current.hints).toHaveLength(1));

    coachHint.mockRejectedValueOnce(new Error('gateway down'));
    vi.advanceTimersByTime(MIN_HINT_INTERVAL_MS);
    await act(async () => { await result.current.requestHint(request); });

    // A hint is a passenger: its failure must never reach the rep or disturb the call.
    expect(result.current.hints).toHaveLength(1);
    expect(result.current.hintCount).toBe(1);
  });

  it('keeps only the last ten hints', async () => {
    const { result } = renderHook(() => useCoachHints());

    for (let i = 0; i < 13; i += 1) {
      coachHint.mockResolvedValueOnce({ hint: `tip ${i}` });
      await act(async () => { await result.current.requestHint(request); });
      vi.advanceTimersByTime(MIN_HINT_INTERVAL_MS);
    }

    await waitFor(() => expect(result.current.hints).toHaveLength(10));
    expect(result.current.hints[0].text).toBe('tip 3');
    expect(result.current.hints.at(-1)!.text).toBe('tip 12');
    expect(result.current.hintCount).toBe(13);
  });

  it('reset clears the panel and the count for the next call', async () => {
    const { result } = renderHook(() => useCoachHints());
    await act(async () => { await result.current.requestHint(request); });
    await waitFor(() => expect(result.current.hints).toHaveLength(1));

    act(() => { result.current.reset(); });

    expect(result.current.hints).toHaveLength(0);
    expect(result.current.hintCount).toBe(0);
    // And the interval starts over, so the next call's first exchange gets a hint immediately.
    await act(async () => { await result.current.requestHint(request); });
    expect(coachHint).toHaveBeenCalledTimes(2);
  });
});
