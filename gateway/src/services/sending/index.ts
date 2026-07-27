// Sending provider selection. Mirrors the AI provider-selection pattern: the
// vendor is chosen by env (SENDING_PROVIDER), defaulting to the mock so the
// system runs end-to-end without vendor credentials. Real adapters register
// here once their keys are wired.

import { config } from '../../config.js';
import { logger } from '../../lib/logger.js';
import type { SendingProvider } from '../../types/index.js';
import { mockSendingProvider } from './mock.adapter.js';
import { smtpImapProvider } from './smtp-imap.adapter.js';

const REGISTRY: Record<string, SendingProvider> = {
  mock: mockSendingProvider,
  smtp: smtpImapProvider, // direct-mailbox: SMTP send + IMAP reply poll (per-user creds)
  // instantly: instantlySendingProvider,   // Phase 1.5+ (needs API key)
  // smartlead: smartleadSendingProvider,
};

let cached: SendingProvider | null = null;

export function getSendingProvider(): SendingProvider {
  if (cached) return cached;
  const name = config.SENDING_PROVIDER;
  const provider = REGISTRY[name];
  if (!provider) {
    logger.warn({ requested: name, available: Object.keys(REGISTRY) }, 'unknown SENDING_PROVIDER; falling back to mock');
    cached = mockSendingProvider;
    return cached;
  }
  cached = provider;
  return cached;
}

// Test hook — reset the memoized provider between cases.
export function __resetSendingProvider(): void {
  cached = null;
}
