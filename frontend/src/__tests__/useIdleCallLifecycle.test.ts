import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useIdleCallLifecycle, type IdleLifecycleConfig } from '../features/train/useIdleCallLifecycle';

// Phase E — designed silence. The clock measures *rep* silence: the prospect talking must never postpone
// the nudge or the hangup, or a dead call would hold its HD-audio channel indefinitely.

const CONFIG: IdleLifecycleConfig = {
  nudgeMs: 45_000,
  hangupMs: 90_000,
  nudgeText: 'Hello? Are you still there?',
  signOffText: "There's nothing coming through. I'm hanging up. Goodbye.",
};

function setup(overrides?: { config?: IdleLifecycleConfig | null; active?: boolean }) {
  const onNudge = vi.fn();
  const onHangup = vi.fn();
  const view = renderHook(
    (props: { config: IdleLifecycleConfig | null; active: boolean }) =>
      useIdleCallLifecycle({ ...props, onNudge, onHangup }),
    {
      initialProps: {
        config: overrides?.config === undefined ? CONFIG : overrides.config,
        active: overrides?.active ?? true,
      },
    },
  );
  return { ...view, onNudge, onHangup };
}

describe('useIdleCallLifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('nudges once at the nudge threshold, then hangs up at the hangup threshold', () => {
    const { onNudge, onHangup } = setup();

    act(() => void vi.advanceTimersByTime(44_000));
    expect(onNudge).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(2_000));
    expect(onNudge).toHaveBeenCalledTimes(1);
    expect(onNudge).toHaveBeenCalledWith(CONFIG.nudgeText);

    // The nudge deliberately does not reset the clock — the hangup is measured from the same silence.
    act(() => void vi.advanceTimersByTime(30_000));
    expect(onNudge).toHaveBeenCalledTimes(1);
    expect(onHangup).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(15_000));
    expect(onHangup).toHaveBeenCalledTimes(1);
    expect(onHangup).toHaveBeenCalledWith(CONFIG.signOffText);
  });

  it('hangs up exactly once even if the call keeps ticking', () => {
    const { onHangup } = setup();
    act(() => void vi.advanceTimersByTime(200_000));
    expect(onHangup).toHaveBeenCalledTimes(1);
  });

  it('rep activity restarts the silence window and re-arms the nudge', () => {
    const { result, onNudge, onHangup } = setup();

    act(() => void vi.advanceTimersByTime(44_000));
    act(() => result.current.noteRepActivity());

    // 44 s of the old window must not count toward the new one.
    act(() => void vi.advanceTimersByTime(44_000));
    expect(onNudge).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(2_000));
    expect(onNudge).toHaveBeenCalledTimes(1);

    // Speaking again after a nudge re-arms it rather than leaving the rep in a nudged-forever state.
    act(() => result.current.noteRepActivity());
    act(() => void vi.advanceTimersByTime(46_000));
    expect(onNudge).toHaveBeenCalledTimes(2);
    expect(onHangup).not.toHaveBeenCalled();
  });

  it('does nothing while the call is inactive or unconfigured', () => {
    const inactive = setup({ active: false });
    act(() => void vi.advanceTimersByTime(200_000));
    expect(inactive.onNudge).not.toHaveBeenCalled();
    expect(inactive.onHangup).not.toHaveBeenCalled();
    inactive.unmount();

    // config === null is the pre-reservation state and the Realtime lane, which handles silence in-model.
    const unconfigured = setup({ config: null });
    act(() => void vi.advanceTimersByTime(200_000));
    expect(unconfigured.onNudge).not.toHaveBeenCalled();
    expect(unconfigured.onHangup).not.toHaveBeenCalled();
    unconfigured.unmount();
  });

  it('stops the clock when the call ends', () => {
    const { rerender, onNudge, onHangup } = setup();

    act(() => void vi.advanceTimersByTime(30_000));
    rerender({ config: CONFIG, active: false });
    act(() => void vi.advanceTimersByTime(200_000));

    expect(onNudge).not.toHaveBeenCalled();
    expect(onHangup).not.toHaveBeenCalled();
  });

  it('stops the clock on unmount', () => {
    const { unmount, onNudge } = setup();
    unmount();
    act(() => void vi.advanceTimersByTime(200_000));
    expect(onNudge).not.toHaveBeenCalled();
  });
});
