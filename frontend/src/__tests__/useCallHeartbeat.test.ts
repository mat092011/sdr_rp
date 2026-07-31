import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCallHeartbeat } from '../features/train/useCallHeartbeat';
import { trainSessionApi } from '../api/gateway';
import type { CallState } from '../features/train/useCallSession';

// Phase E — the heartbeat is what stops a crashed tab from holding an HD-audio channel: the gateway
// counts a channel free once it has gone unheard for 90 s, so a live call has to check in well inside it.

vi.mock('../api/gateway', () => ({ trainSessionApi: { heartbeat: vi.fn() } }));
const mockedHeartbeat = vi.mocked(trainSessionApi.heartbeat);

const SESSION_ID = '11111111-2222-3333-4444-555555555555';

function setup(props: { callSessionId: string | undefined; state: CallState }) {
  return renderHook(
    ({ callSessionId, state }: { callSessionId: string | undefined; state: CallState }) =>
      useCallHeartbeat(callSessionId, state),
    { initialProps: props },
  );
}

describe('useCallHeartbeat', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mockedHeartbeat.mockResolvedValue({ alive: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('beats every 30 s while the call is live — three attempts inside the 90 s TTL', () => {
    setup({ callSessionId: SESSION_ID, state: 'active' });

    act(() => void vi.advanceTimersByTime(29_000));
    expect(mockedHeartbeat).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(1_000));
    expect(mockedHeartbeat).toHaveBeenCalledWith(SESSION_ID);

    act(() => void vi.advanceTimersByTime(60_000));
    expect(mockedHeartbeat).toHaveBeenCalledTimes(3);
  });

  it('beats while a turn is processing — a thinking prospect still holds the channel', () => {
    setup({ callSessionId: SESSION_ID, state: 'processing' });
    act(() => void vi.advanceTimersByTime(30_000));
    expect(mockedHeartbeat).toHaveBeenCalledTimes(1);
  });

  it('does nothing without a reservation', () => {
    setup({ callSessionId: undefined, state: 'active' });
    act(() => void vi.advanceTimersByTime(120_000));
    expect(mockedHeartbeat).not.toHaveBeenCalled();
  });

  it('stops once the call completes, releasing the channel to the TTL', () => {
    const { rerender } = setup({ callSessionId: SESSION_ID, state: 'active' });
    act(() => void vi.advanceTimersByTime(30_000));
    expect(mockedHeartbeat).toHaveBeenCalledTimes(1);

    rerender({ callSessionId: SESSION_ID, state: 'completed' });
    act(() => void vi.advanceTimersByTime(120_000));
    expect(mockedHeartbeat).toHaveBeenCalledTimes(1);
  });

  it('survives a failed beat without surfacing an unhandled rejection', () => {
    mockedHeartbeat.mockRejectedValue(new Error('offline'));
    setup({ callSessionId: SESSION_ID, state: 'active' });
    act(() => void vi.advanceTimersByTime(60_000));
    expect(mockedHeartbeat).toHaveBeenCalledTimes(2);
  });

  it('stops beating on unmount', () => {
    const { unmount } = setup({ callSessionId: SESSION_ID, state: 'active' });
    unmount();
    act(() => void vi.advanceTimersByTime(120_000));
    expect(mockedHeartbeat).not.toHaveBeenCalled();
  });
});
