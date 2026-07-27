import { expect, test } from 'bun:test';
import { buildMessageId, extractInReplyTo, smtpImapProvider } from '../src/services/sending/smtp-imap.adapter.js';
import type { MailboxCredentials, OutboundEmail } from '../src/types/index.js';

const mailbox: MailboxCredentials = {
  fromEmail: 'rep@acme.com', fromName: 'Rep', smtpHost: 'smtp.zoho.com', smtpPort: 465,
  smtpSecure: true, imapHost: 'imap.zoho.com', imapPort: 993, authUser: 'rep@acme.com', password: 'x',
};
const email: OutboundEmail = { tenantId: 't', agentId: 'a1', leadId: 'l1', leadKey: 'email:x@y.z', toEmail: 'x@y.z', subject: 's', body: 'b' };

test('provider declares poll reply mode', () => {
  expect(smtpImapProvider.replyMode).toBe('poll');
  expect(typeof smtpImapProvider.pollReplies).toBe('function');
});

test('buildMessageId embeds agent + sender domain', () => {
  const mid = buildMessageId(email, mailbox);
  expect(mid.startsWith('<a1.')).toBe(true);
  expect(mid.endsWith('@acme.com>')).toBe(true);
});

test('extractInReplyTo prefers In-Reply-To, falls back to the last References id', () => {
  expect(extractInReplyTo('<mid-1@acme.com>', undefined)).toBe('<mid-1@acme.com>');
  expect(extractInReplyTo(undefined, '<root@a> <mid-2@acme.com>')).toBe('<mid-2@acme.com>');
  expect(extractInReplyTo(undefined, undefined)).toBeNull();
  expect(extractInReplyTo('', '')).toBeNull();
});

test('send fails cleanly when no mailbox is provided', async () => {
  const r = await smtpImapProvider.send(email, {});
  expect(r.status).toBe('failed');
  expect(r.error).toBe('NO_MAILBOX_CONNECTED');
});
