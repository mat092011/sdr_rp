// Phase 2: dialer transport (scaffold).
//
// The browser transport (mic → chunked transcription → segment) is live now.
// The DIALER transport streams both-sides call audio server-side and is the
// more likely primary use case — but it needs a telephony provider (Twilio
// Media Streams-class): a WebSocket that receives base64 audio frames, which we
// transcribe and feed to the teleprompter as speaker-tagged segments.
//
// That requires provider credentials + a WS dependency, so it lands in a later
// increment. This module documents the seam and reports availability so the UI
// can offer the dialer option only when it is actually configured.

import { config } from '../config.js';

export interface TeleprompterTransportInfo {
  source: 'browser' | 'dialer';
  available: boolean;
  detail: string;
}

export function isDialerConfigured(): boolean {
  return config.TELEPROMPTER_DIALER_PROVIDER !== 'none';
}

/**
 * Transports the current deployment can offer. Browser is always available;
 * dialer only when a provider is configured (wired in the dialer increment).
 */
export function availableTransports(): TeleprompterTransportInfo[] {
  return [
    { source: 'browser', available: true, detail: 'Mic audio captured in the browser and transcribed in short chunks.' },
    {
      source: 'dialer',
      available: isDialerConfigured(),
      detail: isDialerConfigured()
        ? `Server-side call audio via ${config.TELEPROMPTER_DIALER_PROVIDER}.`
        : 'Not configured. Set TELEPROMPTER_DIALER_PROVIDER + provider credentials to enable both-sides call audio.',
    },
  ];
}
