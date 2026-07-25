import type { FastifyInstance } from 'fastify';
import { verifyUnsubToken, suppress } from '../services/compliance.service.js';
import { logActivity } from '../services/activity-log.service.js';

// Public one-click unsubscribe (auth-exempt: /u/* is skipped in auth.plugin).
// The token is HMAC-signed (tenantId, leadKey), so no session is needed and it
// can't be forged. Supports:
//   GET  /u/:token  — human click → suppress + confirmation page
//   POST /u/:token  — RFC 8058 List-Unsubscribe-Post one-click → suppress + 200
async function doSuppress(token: string): Promise<boolean> {
  const claims = verifyUnsubToken(token);
  if (!claims) return false;
  await suppress(claims.tenantId, claims.leadKey, 'one_click');
  await logActivity({
    tenantId: claims.tenantId,
    leadKey: claims.leadKey,
    activityType: 'lead_released',
    payload: { reason: 'one_click_unsubscribe' },
  });
  return true;
}

const PAGE = (msg: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#111"><h1 style="font-size:1.25rem">${msg}</h1></body></html>`;

export async function unsubscribeRoutes(fastify: FastifyInstance) {
  fastify.get('/u/:token', async (request, reply) => {
    const { token } = request.params as { token: string };
    const ok = await doSuppress(token);
    return reply
      .type('text/html')
      .status(ok ? 200 : 400)
      .send(PAGE(ok ? "You've been unsubscribed. You won't receive further emails." : 'This unsubscribe link is invalid or expired.'));
  });

  fastify.post('/u/:token', async (request, reply) => {
    const { token } = request.params as { token: string };
    const ok = await doSuppress(token);
    return reply.status(ok ? 200 : 400).send({ ok });
  });
}
