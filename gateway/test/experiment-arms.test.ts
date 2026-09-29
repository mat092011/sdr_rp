import { expect, test } from 'bun:test';
import {
  callArmsMetadata,
  DEFAULT_EXPERIMENT_ARMS,
  resolveExperimentArms,
} from '../src/services/train/experiment-arms.service.js';
import type { TenantSettings } from '../src/types/index.js';

// E15 step 1 — the arm policy. The parts that touch Postgres (pinning on the row, reading it back for
// usage rows) are exercised by the live acceptance test `P3-E15`; the decision is pure on purpose.

const withFillers = (value: unknown): TenantSettings => ({ experiments: { fillers: value } } as TenantSettings);

test('with nothing configured every experiment runs its default arm', () => {
  expect(resolveExperimentArms(undefined)).toEqual({ fillers: 'on' });
  expect(resolveExperimentArms({})).toEqual({ fillers: 'on' });
  expect(resolveExperimentArms({ experiments: {} })).toEqual({ fillers: 'on' });
});

test('a tenant can switch the filler bank off, and explicitly on', () => {
  expect(resolveExperimentArms(withFillers('off'))).toEqual({ fillers: 'off' });
  expect(resolveExperimentArms(withFillers('on'))).toEqual({ fillers: 'on' });
});

test('anything but exactly "on" or "off" resolves to the default arm', () => {
  // Hand-edited jsonb: a boolean from someone thinking in feature flags, a share meant for step 2,
  // a capitalised value. None of them may pick an arm by accident.
  for (const value of [false, true, 0, 0.5, 1, 'OFF', 'disabled', '', null, {}]) {
    expect(resolveExperimentArms(withFillers(value))).toEqual({ fillers: 'on' });
  }
});

test('an unknown experiment key is ignored rather than turned into an arm', () => {
  const settings = { experiments: { jev: 'on' } } as unknown as TenantSettings;
  expect(resolveExperimentArms(settings)).toEqual({ fillers: 'on' });
});

test('resolving never mutates the shared default', () => {
  resolveExperimentArms(withFillers('off'));
  expect(DEFAULT_EXPERIMENT_ARMS).toEqual({ fillers: 'on' });
});

test('a row with no call session id is stamped with nothing', async () => {
  // Clients that predate E15 and direct harness calls send no id; their rows stay unstamped rather
  // than carrying a default arm nobody pinned.
  expect(await callArmsMetadata('tenant-1', 'user-1', undefined)).toEqual({});
});
