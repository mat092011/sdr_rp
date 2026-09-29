import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const { releaseMock } = vi.hoisted(() => ({ releaseMock: vi.fn() }));

vi.mock('../api/gateway', () => ({
  trainSessionApi: { releaseSessionOnUnload: releaseMock },
}));

import { useReleaseOnUnload } from '../features/train/useReleaseOnUnload';
import type { CallState } from '../features/train/useCallSession';

// `id` has no default on purpose: a default would swallow the explicit `undefined` the
// no-reservation case is built on, and the test would pass while asserting nothing.
function setup(overrides?: { id?: string | undefined; state?: CallState }) {
  return renderHook(
    (props: { id: string | undefined; state: CallState }) =>
      useReleaseOnUnload(props.id, props.state),
    {
      initialProps: {
        id: overrides && 'id' in overrides ? overrides.id : 'session-1',
        state: overrides?.state ?? 'active',
      },
    },
  );
}

const pagehide = (persisted = false) =>
  window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted }));

describe('useReleaseOnUnload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hands the call back when the page goes away mid-call', () => {
    setup();
    pagehide();
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it('names the call it releases, so the completion row carries its A/B arms (E15)', () => {
    setup();
    pagehide();
    expect(releaseMock).toHaveBeenCalledWith(undefined, 'session-1');
  });

  it.each(['idle', 'setup', 'completed'] as const)('stays quiet in the %s state', (state) => {
    setup({ state });
    pagehide();
    expect(releaseMock).not.toHaveBeenCalled();
  });

  it('stays quiet when the call never got a reservation', () => {
    setup({ id: undefined });
    pagehide();
    expect(releaseMock).not.toHaveBeenCalled();
  });

  it('releases once, not once per event', () => {
    setup();
    pagehide();
    pagehide();
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it('does not release when the tab is merely hidden', () => {
    // The usual advice for beacons is `visibilitychange`, and it is deliberately not used here:
    // switching tabs hides the page, and unlike sending an analytics event this ends a live call.
    setup();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(releaseMock).not.toHaveBeenCalled();
  });

  it('can release again after a restore from the back/forward cache', () => {
    setup();
    pagehide(true);
    expect(releaseMock).toHaveBeenCalledTimes(1);

    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    pagehide(true);
    expect(releaseMock).toHaveBeenCalledTimes(2);
  });

  it('stops listening once the call is over', () => {
    const { rerender } = setup();
    rerender({ id: 'session-1', state: 'completed' });
    pagehide();
    expect(releaseMock).not.toHaveBeenCalled();
  });
});
