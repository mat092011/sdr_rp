import { describe, it, expect } from 'vitest';
import {
  deriveConnectionState,
  isLineOpen,
  HEARTBEAT_FAILURES_LOST,
  type ConnectionSignals,
} from '../features/train/connectionState';

/**
 * The four connection states (§2.4 item 5, T4).
 *
 * This is a priority ordering over five independent signals, which is the kind of thing that is
 * obviously right while you are writing it and quietly wrong three months later when a sixth signal
 * arrives. Each rule below is a sentence someone would say about a real call.
 */

const HEALTHY: ConnectionSignals = {
  starting: false,
  online: true,
  heartbeatFailures: 0,
  realtime: null,
  turnFailed: false,
};

const signals = (overrides: Partial<ConnectionSignals>): ConnectionSignals => ({
  ...HEALTHY,
  ...overrides,
});

describe('deriveConnectionState', () => {
  it('is live when nothing is wrong', () => {
    expect(deriveConnectionState(HEALTHY)).toBe('live');
  });

  it('is connecting while the call is being set up', () => {
    expect(deriveConnectionState(signals({ starting: true }))).toBe('connecting');
    expect(deriveConnectionState(signals({ realtime: 'connecting' }))).toBe('connecting');
  });

  it('is lost the moment the browser goes offline, whatever else is true', () => {
    expect(deriveConnectionState(signals({ online: false }))).toBe('lost');
    expect(deriveConnectionState(signals({ online: false, starting: true }))).toBe('lost');
    expect(deriveConnectionState(signals({ online: false, realtime: 'connected' }))).toBe('lost');
  });

  it('tolerates one missed heartbeat and gives up on the second', () => {
    // 30s apart. One is a dropped request or a gateway restart; two is a minute of silence, which
    // is longer than any pause in a real call.
    expect(deriveConnectionState(signals({ heartbeatFailures: 1 }))).toBe('degraded');
    expect(deriveConnectionState(signals({ heartbeatFailures: HEARTBEAT_FAILURES_LOST }))).toBe('lost');
    expect(deriveConnectionState(signals({ heartbeatFailures: 9 }))).toBe('lost');
  });

  it('reports a reconnecting peer as degraded, not as connecting', () => {
    // Both are "not connected yet". Only one of them is a call in trouble, and calling a
    // reconnection "connecting" would read as progress.
    expect(deriveConnectionState(signals({ realtime: 'interrupted' }))).toBe('degraded');
  });

  it('reports a failed Realtime peer as degraded, because the call continues on HTTP', () => {
    // The load-bearing line. `useRealtimeCall.onFatal` hands the call to the HTTP pipeline instead
    // of ending it, so the rep keeps talking on a slower lane. "Connection lost" here would tell
    // someone to stop when they should keep going.
    expect(deriveConnectionState(signals({ realtime: 'failed' }))).toBe('degraded');
  });

  it('reports a failed turn as degraded', () => {
    expect(deriveConnectionState(signals({ turnFailed: true }))).toBe('degraded');
  });

  it('lets trouble outrank a call that is still starting', () => {
    expect(deriveConnectionState(signals({ starting: true, turnFailed: true }))).toBe('degraded');
    expect(deriveConnectionState(signals({ starting: true, heartbeatFailures: 1 }))).toBe('degraded');
  });

  it('lets lost outrank degraded', () => {
    expect(
      deriveConnectionState(signals({ online: false, realtime: 'interrupted', turnFailed: true })),
    ).toBe('lost');
  });

  it('recovers to live once every signal clears', () => {
    // Nothing latches. A rep who reconnects should see a live phone on the next render, not a
    // warning that has to be dismissed.
    expect(deriveConnectionState(signals({ heartbeatFailures: 0, realtime: 'connected' }))).toBe('live');
  });
});

describe('isLineOpen', () => {
  it('is true exactly while the prospect can still hear the rep', () => {
    expect(isLineOpen('live')).toBe(true);
    // Degraded is still a call. That is the whole reason it is its own state rather than a flavour
    // of lost — the mic stays usable.
    expect(isLineOpen('degraded')).toBe(true);
    expect(isLineOpen('connecting')).toBe(false);
    expect(isLineOpen('lost')).toBe(false);
  });
});
