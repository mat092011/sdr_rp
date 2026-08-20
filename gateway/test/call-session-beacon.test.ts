import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { errorHandler } from '../src/plugins/error-handler.js';
import { config } from '../src/config.js';
import { callSessionRoutes } from '../src/routes/ai/call-sessions.js';

/**
 * `POST /ai/call-session/release` accepts `text/plain` so `navigator.sendBeacon` can reach it with
 * no CORS preflight — a page being torn down cannot complete one. This pins how far that exemption
 * reaches.
 *
 * The mechanism is subtler than "no preflight". Fastify accepts `text/plain` on every route out of
 * the box, so the preflight was never the barrier; what protects the other routes is that its
 * default parser yields a raw **string**, and every zod schema here rejects a string with a 400
 * before touching the database. The route's own parser `JSON.parse`s instead, producing an object
 * the schema accepts — so scoping it is what keeps the other four routes at "harmless 400" rather
 * than making them writable by any site the browser will attach a cookie for.
 *
 * Hence the assertions below check the *outcome* (validation refuses a string body) rather than a
 * 415, which Fastify's built-in parser means never happens.
 *
 * Nothing here reaches the database: the string bodies fail validation, and the origin check runs
 * before the handler reads anything.
 */

let app: FastifyInstance;

const beacon = (url: string) => ({
  method: 'POST' as const,
  url,
  headers: { 'content-type': 'text/plain', origin: config.CORS_ORIGIN },
  payload: JSON.stringify({ usage: {} }),
});

beforeAll(async () => {
  app = Fastify();
  await app.register(errorHandler);
  // Stand in for the global auth/tenant plugins so requireTenantConsistency passes.
  app.addHook('onRequest', async (req) => {
    (req as unknown as { user: unknown }).user = { id: 'u1', tenantId: 't1' };
    (req as unknown as { tenant: unknown }).tenant = { id: 't1', settings: {} };
  });
  await app.register(callSessionRoutes);
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('the text/plain exemption is scoped to the beacon route', () => {
  test.each([
    ['POST', '/ai/call-session/start'],
    ['POST', '/ai/call-session/heartbeat'],
    ['POST', '/ai/call-session/complete'],
    ['PUT', '/ai/call-session'],
  ] as const)('%s %s does not act on a text/plain body', async (method, url) => {
    const res = await app.inject({ ...beacon(url), method });

    // The message, not just the status: every schema here refuses a malformed *object* with a 400
    // too, so only "received string" proves the body was never parsed into one. Verified against a
    // deliberately re-broken build — moving the parser to the parent flips this message, and
    // /complete (whose schema accepts this payload) goes on to reach the database.
    expect(res.statusCode).toBe(400);
    const { error } = JSON.parse(res.body);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.message).toContain('received string');
  });

  test('the beacon route does parse it, into an object', async () => {
    // A foreign origin is refused by the handler, which can only mean the body parsed into an
    // object first: a string would have failed validation with a 400 and never reached the check.
    const res = await app.inject({
      ...beacon('/ai/call-session/release'),
      headers: { 'content-type': 'text/plain', origin: 'https://evil.example' },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('the beacon route refuses a foreign origin', () => {
  test('rejects a cross-origin post outright', async () => {
    const res = await app.inject({
      ...beacon('/ai/call-session/release'),
      headers: { 'content-type': 'text/plain', origin: 'https://evil.example' },
    });
    expect(res.statusCode).toBe(403);
  });

  test('a same-origin beacon gets past the origin check', async () => {
    // Reaches the handler proper, which then needs a database — so anything other than 403 means
    // the guard let it through, which is what this asserts.
    const res = await app.inject(beacon('/ai/call-session/release'));
    expect(res.statusCode).not.toBe(403);
  });
});
