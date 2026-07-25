// Agent Creator — compliance for direct-mailbox sends.
//
// Because the agent sends from a real mailbox (no vendor), WE are responsible
// for CAN-SPAM/GDPR: every outbound must carry a working opt-out + identify the
// sender, and opted-out people must never be contacted again. This module
// provides: a signed one-click unsubscribe token, the footer builder, and the
// suppression-list read/write.

import crypto from 'node:crypto';
import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { config } from '../config.js';

const HMAC_KEY = Buffer.from(config.ENCRYPTION_KEY, 'hex');

function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s: string): Buffer {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

/**
 * Signed, stateless unsubscribe token binding (tenantId, leadKey). HMAC-SHA256
 * so the one-click endpoint can verify without a DB lookup and it can't be
 * forged. Format: <payloadB64url>.<sigB64url>.
 */
export function buildUnsubToken(tenantId: string, leadKey: string): string {
  const payload = b64url(Buffer.from(JSON.stringify({ t: tenantId, k: leadKey })));
  const sig = b64url(crypto.createHmac('sha256', HMAC_KEY).update(payload).digest());
  return `${payload}.${sig}`;
}

export function verifyUnsubToken(token: string): { tenantId: string; leadKey: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts as [string, string];
  const expected = crypto.createHmac('sha256', HMAC_KEY).update(payload).digest();
  const given = fromB64url(sig);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const obj = JSON.parse(fromB64url(payload).toString('utf8')) as { t?: string; k?: string };
    if (!obj.t || !obj.k) return null;
    return { tenantId: obj.t, leadKey: obj.k };
  } catch {
    return null;
  }
}

/** Absolute one-click unsubscribe URL, or null when no public API URL is set. */
export function unsubscribeUrl(token: string): string | null {
  return config.PUBLIC_API_URL ? `${config.PUBLIC_API_URL.replace(/\/$/, '')}/u/${token}` : null;
}

/**
 * Append the compliance footer to an email body. Always includes a
 * reply-to-unsubscribe instruction (honoured by the reply classifier) and the
 * sender's postal address when configured; adds the one-click link when a URL
 * is available. Pure.
 */
export function appendComplianceFooter(
  body: string,
  opts: { unsubUrl?: string | null; mailingAddress?: string | null },
): string {
  const lines: string[] = ['', '—'];
  if (opts.unsubUrl) lines.push(`Unsubscribe: ${opts.unsubUrl}`);
  lines.push("Don't want these emails? Reply with \"unsubscribe\" and we'll stop.");
  if (opts.mailingAddress) lines.push(opts.mailingAddress);
  return `${body}\n${lines.join('\n')}`;
}

export async function isSuppressed(tenantId: string, leadKey: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from('suppressions')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('lead_key', leadKey)
    .maybeSingle();
  return !!data;
}

export async function suppress(tenantId: string, leadKey: string, reason: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('suppressions')
    .upsert({ tenant_id: tenantId, lead_key: leadKey, reason }, { onConflict: 'tenant_id,lead_key' });
  if (error) logger.error({ err: error, tenantId, leadKey }, 'suppress failed');
}
