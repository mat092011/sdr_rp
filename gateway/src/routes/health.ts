import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { getDb } from '../lib/db.js';
import { getLastLoad, getPromptsSource, getPromptsVersion } from '../services/global-prompts.js';
import { promptContractHash } from '../lib/prompt-contract.js';

export async function healthRoutes(fastify: FastifyInstance) {
  fastify.get('/health', async (_request, reply) => {
    // Check DB connectivity
    try {
      await sql`select 1`.execute(getDb());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      fastify.log.error({ err: message }, 'health check: db unreachable');
      return reply.status(503).send({
        status: 'unhealthy',
        db: 'disconnected',
      });
    }

    // Prompts ship on their own cadence now, so "which prompts is this environment running" is no
    // longer answerable from the app's git history. The deploy pipeline asserts promptsVersion here
    // after every swap and reverts if it does not match, so this field is load-bearing, not
    // decorative. lastPromptLoad surfaces a rejected artifact, which otherwise looks like "the
    // deploy did nothing".
    const lastLoad = getLastLoad();
    return reply.send({
      status: 'healthy',
      db: 'connected',
      promptsVersion: getPromptsVersion(),
      promptsSource: getPromptsSource(),
      // Fingerprint of the contract THIS binary compiled. The prompt-deploy pipeline compares it
      // against the artifact's before swapping, so an artifact validated against a different
      // contract is refused up front instead of being rejected after the swap.
      promptContractHash: promptContractHash(),
      lastPromptLoad: {
        ok: lastLoad.ok,
        at: lastLoad.at,
        ...(lastLoad.errors ? { errors: lastLoad.errors } : {}),
      },
      timestamp: new Date().toISOString(),
    });
  });
}
