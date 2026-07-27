import { expect, test } from 'bun:test';
import { availableTransports, isDialerConfigured } from '../src/services/dialer-transport.service.js';

// Default config (TELEPROMPTER_DIALER_PROVIDER unset → 'none') in the test env.
test('browser transport is always available; dialer is gated on config', () => {
  const transports = availableTransports();
  const browser = transports.find((t) => t.source === 'browser');
  const dialer = transports.find((t) => t.source === 'dialer');
  expect(browser?.available).toBe(true);
  expect(dialer?.available).toBe(isDialerConfigured());
  expect(isDialerConfigured()).toBe(false); // no provider configured by default
});
