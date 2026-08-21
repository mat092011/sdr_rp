import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useIdleCallLifecycle, type IdleLifecycleConfig } from '../features/train/useIdleCallLifecycle';

// Phase E — designed silence. The clock measures *rep* silence: the prospect talking must never postpone
// the nudge or the hangup, or a dead call would hold its HD-audio channel indefinitely.

const CONFIG: IdleLifecycleConfig = {
  nudgeMs: 45_000,
  hangupMs: 90_000,
  maxOpenMicMs: 180_000,
  nudgeText: 'Hello? Are you still there?',
  signOffText: "There's nothing coming through. I'm hanging up. Goodbye.",
};

type Props = {
  config: IdleLifecycleConfig | null;
  active: boolean;
  repSpeaking: boolean;
  prospectSpeaking: boolean;
};

function setup(overrides?: Partial<Props>) {
  const onNudge = vi.fn();
  const onHangup = vi.fn();
  const view = renderHook(
    (props: Props) => useIdleCallLifecycle({ ...props, onNudge, onHangup }),
    {
      initialProps: {
        config: overrides?.config === undefined ? CONFIG : overrides.config,
        active: overrides?.active ?? true,
        repSpeaking: overrides?.repSpeaking ?? false,
        prospectSpeaking: overrides?.prospectSpeaking ?? false,
      },
    },
  );
  return { ...view, onNudge, onHangup };
}

const props = (overrides?: Partial<Props>): Props => ({
  config: CONFIG,
  active: true,
  repSpeaking: false,
  prospectSpeaking: false,
  ...overrides,
});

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
    const { rerender, onNudge, onHangup } = setup();

    act(() => void vi.advanceTimersByTime(44_000));
    // One tick with the mic open is rep activity.
    rerender(props({ repSpeaking: true }));
    act(() => void vi.advanceTimersByTime(1_000));
    rerender(props());

    // 44 s of the old window must not count toward the new one.
    act(() => void vi.advanceTimersByTime(44_000));
    expect(onNudge).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(2_000));
    expect(onNudge).toHaveBeenCalledTimes(1);

    // Speaking again after a nudge re-arms it rather than leaving the rep in a nudged-forever state.
    rerender(props({ repSpeaking: true }));
    act(() => void vi.advanceTimersByTime(1_000));
    rerender(props());
    act(() => void vi.advanceTimersByTime(46_000));
    expect(onNudge).toHaveBeenCalledTimes(2);
    expect(onHangup).not.toHaveBeenCalled();
  });

  // E7: the bug was sampling `isRecording` on its edge, so a rep who simply kept talking was
  // interrupted at 45 s and the call completed as `abandoned` at 90 s.
  it('does not interrupt a rep who holds the mic open past the nudge threshold', () => {
    const { rerender, onNudge, onHangup } = setup({ repSpeaking: true });

    act(() => void vi.advanceTimersByTime(60_000));
    expect(onNudge).not.toHaveBeenCalled();
    expect(onHangup).not.toHaveBeenCalled();

    // Releasing resumes the clock from the release, not from when recording started.
    rerender(props());
    act(() => void vi.advanceTimersByTime(44_000));
    expect(onNudge).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(2_000));
    expect(onNudge).toHaveBeenCalledTimes(1);
  });

  // Was "never hangs up (walkie mode, accepted)". In `walkie` the mic stays open until a second tap,
  // so a rep who walked away held the silence clock — and their HD channel — for as long as the tab
  // lived. That was the only unbounded channel hold in the system; `maxOpenMicMs` bounds it without
  // touching the case above, where a rep really is talking.
  it('stops crediting an open mic past the ceiling, then runs the normal nudge and hangup', () => {
    const { onNudge, onHangup } = setup({ repSpeaking: true });

    // Still counted as activity right up to the ceiling.
    act(() => void vi.advanceTimersByTime(179_000));
    expect(onNudge).not.toHaveBeenCalled();

    // Past it the clock runs again, measured from the ceiling rather than from when the mic opened,
    // so the rep is checked in on ~45 s later and hung up on ~45 s after that. Exact tick offsets
    // are not asserted: the ceiling is a bound, not a deadline.
    act(() => void vi.advanceTimersByTime(51_000));
    expect(onNudge).toHaveBeenCalledTimes(1);
    expect(onHangup).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(45_000));
    expect(onHangup).toHaveBeenCalledTimes(1);
  });

  it('treats a zero ceiling as no ceiling, so the bound can be switched off', () => {
    const { onNudge, onHangup } = setup({
      config: { ...CONFIG, maxOpenMicMs: 0 },
      repSpeaking: true,
    });

    act(() => void vi.advanceTimersByTime(600_000));
    expect(onNudge).not.toHaveBeenCalled();
    expect(onHangup).not.toHaveBeenCalled();
  });

  it('restarts the ceiling each time the mic is reopened', () => {
    const { rerender, onNudge } = setup({ repSpeaking: true });

    // Two long-but-legitimate utterances, each under the ceiling, with a breath between them.
    act(() => void vi.advanceTimersByTime(170_000));
    rerender(props({ repSpeaking: false }));
    act(() => void vi.advanceTimersByTime(1_000));
    rerender(props({ repSpeaking: true }));
    act(() => void vi.advanceTimersByTime(170_000));

    expect(onNudge).not.toHaveBeenCalled();
  });

  // Prospect audio must only *defer* the nudge. If it reset the clock like rep activity does, the
  // nudge's own playback would re-arm the nudge and the call would never hang up.
  it('defers a nudge while the prospect is speaking, then fires it immediately after', () => {
    const { rerender, onNudge, onHangup } = setup({ prospectSpeaking: true });

    act(() => void vi.advanceTimersByTime(46_000));
    expect(onNudge).not.toHaveBeenCalled();

    rerender(props());
    act(() => void vi.advanceTimersByTime(1_000));
    expect(onNudge).toHaveBeenCalledTimes(1);

    // The hangup deadline kept running underneath rather than restarting.
    act(() => void vi.advanceTimersByTime(44_000));
    expect(onHangup).toHaveBeenCalledTimes(1);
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
    rerender(props({ active: false }));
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
