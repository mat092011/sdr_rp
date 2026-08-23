import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { previewInvite, setInviteName } from '../../services/invite.service.js';

/**
 * The two routes in this gateway that serve somebody who does not have an account yet.
 *
 * `/accept-invite` is reached by definition without a session — it is where the invitee creates
 * the password that gets them one. `STITCH_BRIEF.md` X3 asks that page to name the organisation
 * being joined and to collect the invitee's own name, and neither is possible from a browser
 * holding nothing but a one-time token. See `services/invite.service.ts` for why resolving that
 * token here is safe, and for the two rules it deliberately stands outside.
 *
 * **POST, with the token in the body, on purpose.** A GET would put a live single-use credential
 * into the access log of every proxy between here and the browser. Bodies are not logged.
 *
 * Rate limiting is the global 100/minute from `server.ts`. Nothing tighter is warranted: the token
 * is 24 random characters, so guessing is not a threat model a per-route limit changes.
 */
export async function inviteRoutes(fastify: FastifyInstance) {
  const tokenSchema = z.string().min(1).max(200);

  fastify.post('/invites/preview', async (request, reply) => {
    const { token } = z.object({ token: tokenSchema }).parse(request.body);
    return reply.send(await previewInvite(token));
  });

  /**
   * Set the invitee's own name, before the password is set rather than after.
   *
   * The order is the point. `auth_user.name` is what the session cookie carries, and Better Auth
   * caches that cookie for five minutes — so a name written *after* sign-in would leave the new
   * user greeted by the admin's spelling on the first screen they ever see. Written first, the
   * session is minted from the corrected row.
   *
   * The cost is that a failed password step leaves the name applied to an account that has not
   * been activated. That is the harmless half: the invite link still works, and the only thing
   * changed is whose spelling of the name is on the row.
   */
  fastify.post('/invites/name', async (request, reply) => {
    const { token, fullName } = z
      .object({ token: tokenSchema, fullName: z.string().min(1).max(100) })
      .parse(request.body);

    const ok = await setInviteName(token, fullName);
    if (!ok) return reply.status(400).send({ error: { code: 'INVALID_TOKEN', message: 'Invalid or expired invite token' } });
    return reply.status(204).send();
  });
}
