// Agent Creator — Phase 1d: connected sending mailboxes (per-user SMTP/IMAP).
//
// One mailbox per user; the app-specific password is encrypted at rest via
// encryption.ts. The decrypted credentials never leave the gateway — routes
// return a redacted status only.

import nodemailer from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { encrypt, decrypt } from './encryption.js';
import { createAppError } from '../types/index.js';
import type { MailboxCredentials } from '../types/index.js';

export interface MailboxInput {
  fromEmail: string;
  fromName?: string | null;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  imapHost: string;
  imapPort: number;
  authUser: string;
  password: string;
}

// Redacted view safe to return to the client (never the password).
export interface MailboxStatus {
  connected: boolean;
  fromEmail?: string;
  fromName?: string | null;
  smtpHost?: string;
  imapHost?: string;
  isActive?: boolean;
}

export async function getMailboxStatus(userId: string, tenantId: string): Promise<MailboxStatus> {
  const { data } = await supabaseAdmin
    .from('user_mailboxes')
    .select('from_email, from_name, smtp_host, imap_host, is_active')
    .eq('user_id', userId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (!data) return { connected: false };
  const row = data as Record<string, unknown>;
  return {
    connected: true,
    fromEmail: row.from_email as string,
    fromName: (row.from_name as string | null) ?? null,
    smtpHost: row.smtp_host as string,
    imapHost: row.imap_host as string,
    isActive: row.is_active as boolean,
  };
}

export async function saveMailbox(userId: string, tenantId: string, input: MailboxInput): Promise<MailboxStatus> {
  const { error } = await supabaseAdmin.from('user_mailboxes').upsert(
    {
      tenant_id: tenantId,
      user_id: userId,
      from_email: input.fromEmail,
      from_name: input.fromName ?? null,
      smtp_host: input.smtpHost,
      smtp_port: input.smtpPort,
      smtp_secure: input.smtpSecure,
      imap_host: input.imapHost,
      imap_port: input.imapPort,
      auth_user: input.authUser,
      secret_enc: encrypt(input.password),
      is_active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) {
    logger.error({ err: error, userId }, 'saveMailbox failed');
    throw createAppError('MAILBOX_SAVE_FAILED', 'Could not save mailbox', 500);
  }
  return getMailboxStatus(userId, tenantId);
}

// Decrypted credentials for server-side send/poll. Never exposed to clients.
export async function getMailboxCredentials(userId: string, tenantId: string): Promise<MailboxCredentials | null> {
  const { data } = await supabaseAdmin
    .from('user_mailboxes')
    .select('*')
    .eq('user_id', userId)
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .maybeSingle();
  if (!data) return null;
  const row = data as Record<string, unknown>;
  return {
    fromEmail: row.from_email as string,
    fromName: (row.from_name as string | null) ?? null,
    smtpHost: row.smtp_host as string,
    smtpPort: row.smtp_port as number,
    smtpSecure: row.smtp_secure as boolean,
    imapHost: row.imap_host as string,
    imapPort: row.imap_port as number,
    authUser: row.auth_user as string,
    password: decrypt(row.secret_enc as string),
  };
}

// Resolve the mailbox of an agent's OWNER (campaigns.user_id) — agents send as
// the rep who owns them (per-user scope).
export async function getMailboxForAgent(agentId: string, tenantId: string): Promise<MailboxCredentials | null> {
  const { data } = await supabaseAdmin
    .from('campaigns')
    .select('user_id')
    .eq('id', agentId)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  const ownerId = (data as { user_id?: string } | null)?.user_id;
  if (!ownerId) return null;
  return getMailboxCredentials(ownerId, tenantId);
}

// Verify SMTP + IMAP connectivity for the given credentials (used by the
// connect flow before saving/activating).
export async function testMailbox(input: MailboxInput): Promise<{ smtp: boolean; imap: boolean; error?: string }> {
  const result = { smtp: false, imap: false, error: undefined as string | undefined };
  const transport = nodemailer.createTransport({
    host: input.smtpHost,
    port: input.smtpPort,
    secure: input.smtpSecure,
    auth: { user: input.authUser, pass: input.password },
  });
  try {
    await transport.verify();
    result.smtp = true;
  } catch (err) {
    result.error = `SMTP: ${(err as Error).message}`;
  } finally {
    transport.close();
  }

  const client = new ImapFlow({
    host: input.imapHost,
    port: input.imapPort,
    secure: true,
    auth: { user: input.authUser, pass: input.password },
    logger: false,
  });
  try {
    await client.connect();
    result.imap = true;
    await client.logout();
  } catch (err) {
    result.error = (result.error ? result.error + '; ' : '') + `IMAP: ${(err as Error).message}`;
  }
  return result;
}

export async function updateLastSeenUid(userId: string, tenantId: string, uid: number): Promise<void> {
  await supabaseAdmin
    .from('user_mailboxes')
    .update({ last_seen_uid: uid, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('tenant_id', tenantId);
}
