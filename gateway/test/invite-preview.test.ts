import { describe, expect, it } from 'bun:test';
import { previewFailure, verificationIdentifier } from '../src/services/invite.service.js';
import { PUBLIC_INVITE_ROUTES } from '../src/plugins/auth.plugin.js';

/**
 * The accept-invite page resolves its own token, without a session, so two things have to hold
 * that nothing else in the suite would notice breaking.
 *
 * The identifier format is not ours — it is Better Auth's, read out of
 * `better-auth/dist/api/routes/password.mjs`. If a version bump changes it, every invite silently
 * becomes "this link is invalid" with no error anywhere. Pinning it here turns a library upgrade
 * into a failing test instead of a support ticket.
 */
describe('invite token identifier', () => {
  it('matches the key Better Auth writes for a reset-password token', () => {
    expect(verificationIdentifier('abc123')).toBe('reset-password:abc123');
  });
});

describe('previewFailure', () => {
  const now = new Date('2026-08-23T12:00:00Z');

  it('treats a missing row as unknown rather than expired', () => {
    // Better Auth deletes the row when the password is set, so "already used" and "never
    // existed" arrive identically. Saying "expired" here would tell an invitee to wait for a
    // link that is never coming.
    expect(previewFailure(undefined, now)).toBe('unknown');
  });

  it('reports an elapsed expiry as expired', () => {
    expect(previewFailure({ expiresAt: new Date('2026-08-23T11:59:59Z') }, now)).toBe('expired');
  });

  it('treats the expiry instant itself as expired', () => {
    // Better Auth's own check is `expiresAt < new Date()`, which admits the exact instant. The
    // boundary is a second wide at most and nobody will ever hit it; it is fixed here because a
    // preview that succeeds where the subsequent reset fails is the worse of the two errors.
    expect(previewFailure({ expiresAt: new Date('2026-08-23T12:00:00Z') }, now)).toBe('expired');
  });

  it('passes a live token through', () => {
    expect(previewFailure({ expiresAt: new Date('2026-08-23T12:00:01Z') }, now)).toBeNull();
  });
});

describe('public invite routes', () => {
  it('exempts exactly the two routes the signed-out page needs', () => {
    // This set is a hole in the gateway's authentication. It is small on purpose; a third entry
    // should be a decision somebody makes, not a line that arrives with a feature.
    expect([...PUBLIC_INVITE_ROUTES].sort()).toEqual(['/invites/name', '/invites/preview']);
  });
});
