import nodemailer from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { logger } from '../../lib/logger.js';
import type {
  InboundReply,
  MailboxCredentials,
  OutboundEmail,
  PollResult,
  SendContext,
  SendResult,
  SendingProvider,
} from '../../types/index.js';

// Direct-mailbox sending provider: SMTP to send as the rep's own mailbox, IMAP
// to read replies back. Generic (works for Zoho and any host); credentials are
// the connected user's app-specific password, passed in decrypted via ctx.
//
// Reply matching uses standard email threading: we stamp a Message-ID on send
// and store it as provider_message_id; a reply's In-Reply-To/References then
// points back to it (see buildMessageId / reply parsing below).

// Deterministic-ish Message-ID for an outbound. Domain taken from the sender.
export function buildMessageId(email: OutboundEmail, mailbox: MailboxCredentials): string {
  const domain = (mailbox.fromEmail.split('@')[1] || 'localhost').trim();
  const token = `${email.agentId}.${email.leadKey ?? email.leadId ?? 'anon'}.${Date.now()}`;
  return `<${token}@${domain}>`;
}

// Normalize a reply's threading header to the bare Message-ID we stored.
export function extractInReplyTo(inReplyTo: string | undefined, references: string | undefined): string | null {
  const raw = (inReplyTo || references || '').trim();
  if (!raw) return null;
  // References is space-separated; the last id is the immediate parent.
  const ids = raw.split(/\s+/).filter(Boolean);
  return ids[ids.length - 1] ?? null;
}

export const smtpImapProvider: SendingProvider = {
  name: 'smtp',
  replyMode: 'poll',

  async send(email: OutboundEmail, ctx?: SendContext): Promise<SendResult> {
    const mailbox = ctx?.mailbox;
    if (!mailbox) {
      return { providerMessageId: '', status: 'failed', error: 'NO_MAILBOX_CONNECTED' };
    }
    const messageId = buildMessageId(email, mailbox);
    const transport = nodemailer.createTransport({
      host: mailbox.smtpHost,
      port: mailbox.smtpPort,
      secure: mailbox.smtpSecure,
      auth: { user: mailbox.authUser, pass: mailbox.password },
    });
    try {
      await transport.sendMail({
        from: mailbox.fromName ? `${mailbox.fromName} <${mailbox.fromEmail}>` : mailbox.fromEmail,
        to: email.toEmail,
        subject: email.subject,
        text: email.body,
        messageId,
        ...(ctx?.inReplyTo ? { inReplyTo: ctx.inReplyTo, references: ctx.inReplyTo } : {}),
        // RFC 8058 one-click unsubscribe — required for compliant bulk-ish sending
        // and a strong deliverability signal.
        ...(ctx?.unsubscribeUrl
          ? {
              headers: {
                'List-Unsubscribe': `<${ctx.unsubscribeUrl}>`,
                'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
              },
            }
          : {}),
      });
      // We control the Message-ID, so return it as the provider id for reply
      // matching (strip the angle brackets for storage consistency).
      return { providerMessageId: messageId.replace(/^<|>$/g, ''), status: 'sent' };
    } catch (err) {
      logger.error({ err, to: email.toEmail }, 'smtp send failed');
      return { providerMessageId: messageId.replace(/^<|>$/g, ''), status: 'failed', error: (err as Error).message };
    } finally {
      transport.close();
    }
  },

  // Poll the mailbox for replies newer than sinceUid. Returns normalized
  // InboundReply objects + the highest UID seen (the new cursor).
  async pollReplies(mailbox: MailboxCredentials, sinceUid?: number): Promise<PollResult> {
    const client = new ImapFlow({
      host: mailbox.imapHost,
      port: mailbox.imapPort,
      secure: true,
      auth: { user: mailbox.authUser, pass: mailbox.password },
      logger: false,
    });
    const replies: InboundReply[] = [];
    let lastUid = sinceUid ?? 0;

    await client.connect();
    try {
      const lock = await client.getMailboxLock('INBOX');
      try {
        // Fetch messages with UID greater than the cursor ({ uid: true } makes
        // the range UID-based rather than sequence-based).
        const range = `${(sinceUid ?? 0) + 1}:*`;
        for await (const msg of client.fetch(range, { uid: true, source: true }, { uid: true })) {
          if (typeof msg.uid === 'number') lastUid = Math.max(lastUid, msg.uid);
          if (!msg.source) continue;
          const parsed = await simpleParser(msg.source as Buffer);
          const providerMessageId = extractInReplyTo(parsed.inReplyTo, refsToString(parsed.references));
          if (!providerMessageId) continue; // not a reply to one of our sends
          replies.push({
            provider: 'smtp',
            providerMessageId: providerMessageId.replace(/^<|>$/g, ''),
            leadKey: null, // resolved from the matched outbound in the reply handler
            text: parsed.text ?? (typeof parsed.html === 'string' ? parsed.html : '') ?? '',
          });
        }
      } finally {
        lock.release();
      }
    } catch (err) {
      logger.error({ err, host: mailbox.imapHost }, 'imap poll failed');
    } finally {
      await client.logout().catch(() => undefined);
    }
    return { replies, lastUid };
  },
};

function refsToString(references: string | string[] | undefined): string | undefined {
  if (!references) return undefined;
  return Array.isArray(references) ? references.join(' ') : references;
}
