/**
 * The call's connection state (§2.4 item 5) — `connecting | live | degraded | lost`.
 *
 * The page used to label which pipeline was carrying the call, which is not a statement about
 * whether it is working. A rep whose network died saw the same chrome as a rep mid-sentence. T4 asks
 * for the opposite: the phone is the status surface, and it has to read at a glance from across a
 * desk.
 *
 * Everything below is derived from signals that already existed and were being discarded — the
 * browser's own online flag, the Phase E heartbeat (whose failures were swallowed by a bare
 * `.catch(() => {})`), and whether the last turn errored. No new telemetry, no polling loop invented
 * to have something to show.
 */

export type ConnectionState = 'connecting' | 'live' | 'degraded' | 'lost';

export interface ConnectionSignals {
  /** The call is still being set up: reservation, opener, or the peer's first handshake. */
  starting: boolean;
  /** `navigator.onLine`. False is the one signal that is unambiguous. */
  online: boolean;
  /** Consecutive failed heartbeats. Each is a 30s round trip to the gateway. */
  heartbeatFailures: number;
  /** The last turn came back as an error the rep can retry by speaking again. */
  turnFailed: boolean;
}

/**
 * Two heartbeats, not one. A single failure is a dropped request — the interval is 30s and the
 * gateway restarts in less. Two is a minute of silence from the server, which is longer than any
 * pause in a real call, and by then the rep needs to be told rather than left talking to nothing.
 */
export const HEARTBEAT_FAILURES_LOST = 2;

/**
 * Worst state wins, and the order is deliberate.
 *
 * `lost` outranks `connecting` because a call that is still starting when the network drops is lost,
 * not connecting. `degraded` outranks `connecting` for the same reason in the other direction: a
 * call in trouble should not read as progress.
 */
export function deriveConnectionState(signals: ConnectionSignals): ConnectionState {
  if (!signals.online) return 'lost';
  if (signals.heartbeatFailures >= HEARTBEAT_FAILURES_LOST) return 'lost';

  if (signals.heartbeatFailures > 0) return 'degraded';
  if (signals.turnFailed) return 'degraded';

  if (signals.starting) return 'connecting';
  return 'live';
}

/** Whether the prospect can still hear the rep. Drives the phone's glow and the mic controls. */
export function isLineOpen(state: ConnectionState): boolean {
  return state === 'live' || state === 'degraded';
}
