import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import websocket from '@fastify/websocket';
import { config } from './config.js';
import { closeDb } from './lib/db.js';
import { logger } from './lib/logger.js';
import { loadPrompts } from './services/global-prompts.js';
import { auth } from './lib/auth.js';
import { errorHandler } from './plugins/error-handler.js';
import { authPlugin } from './plugins/auth.plugin.js';
import { tenantPlugin } from './plugins/tenant.plugin.js';
import { healthRoutes } from './routes/health.js';
import { promptContractRoutes } from './routes/prompt-contract.js';
import { tenantRoutes, tenantUserRoutes, aiKeyRoutes, modelConfigRoutes, adminUserRoutes, userSelfRoutes } from './routes/tenants/index.js';
import { generateEmailsRoutes } from './routes/ai/generate-emails.js';
import { sequencesRoutes } from './routes/ai/sequences.js';
import { researchRoutes } from './routes/ai/research.js';
import { chatRoutes } from './routes/ai/chat.js';
import { coachHintRoutes } from './routes/ai/coach-hint.js';
import { coachRoutes } from './routes/ai/coach.js';
import { callSessionRoutes } from './routes/ai/call-sessions.js';
import { transcribeRoutes } from './routes/ai/transcribe.js';
import { transcribeStreamRoutes } from './routes/ai/transcribe-stream.js';
import { ttsRoutes } from './routes/ai/tts.js';
import { ttsStreamRoutes } from './routes/ai/tts-stream.js';
import { trainAssetRoutes } from './routes/ai/train-assets.js';
import { assistantRoutes } from './routes/ai/assistant.js';
import { usageRoutes } from './routes/usage/index.js';
import { reportsRoutes } from './routes/reports/index.js';
import { trainPromptRoutes } from './routes/train-prompts/index.js';
import { aiPromptRoutes } from './routes/ai-prompts/index.js';
import { campaignRoutes } from './routes/campaigns/index.js';
import { accountNoteRoutes } from './routes/account-notes/index.js';
import { buyerSegmentRoutes } from './routes/buyer-segments/index.js';
import { capabilityRoutes } from './routes/capabilities/index.js';
import { generationFeedbackRoutes } from './routes/ai/generation-feedback.js';
import { generatePreflightRoutes } from './routes/ai/generate-preflight.js';
import { generatedEmailsRoutes } from './routes/ai/generated-emails.js';
import { campaignChatRoutes } from './routes/ai/campaign-chat.js';
import { apolloRoutes } from './routes/apollo/index.js';
import { problemReportsRoutes } from './routes/problem-reports/index.js';
import { leadApplicationRoutes } from './routes/lead-applications/index.js';
import { demoRoutes } from './routes/demo/index.js';
import { inviteRoutes } from './routes/invites/index.js';

// Reuse the app logger rather than letting Fastify build a second pino instance: the inline options
// were character-identical apart from `redact`, so `request.log`/`fastify.log` silently escaped the
// redaction list in lib/logger.ts. Fastify merges its own req/res/err serializers on top of a passed
// instance, so request logging is unchanged.
//
// That merge is also why the User-Agent is bound here and not via a `req` serializer in
// lib/logger.ts: Fastify would overwrite such a serializer with its own, and the code would look
// correct while logging nothing. `childLoggerFactory` runs per request and Fastify leaves it alone.
// The UA is what tells us which browsers real users are on — the question that decides whether we
// can raise the CSS baseline. Server-side means it is unsampled: no ad-blocker, no consent gate.
const fastify = Fastify({
  loggerInstance: logger,
  childLoggerFactory(log, bindings, opts, req) {
    (bindings as Record<string, unknown>).ua = req.headers['user-agent'] ?? null;
    return log.child(bindings, opts);
  },
});

async function buildApp() {
  fastify.addHook('onClose', async () => {
    await closeDb();
  });

  // Error handler first
  await fastify.register(errorHandler);

  // Security
  await fastify.register(cors, {
    origin: config.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await fastify.register(helmet);
  await fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  });
  await fastify.register(multipart, {
    limits: {
      fileSize: 25 * 1024 * 1024, // 25MB max audio
    },
  });

  // C6a — the browser→gateway audio uplink. Registered on the main app rather than a second
  // Bun.serve listener so the upgrade request passes through authPlugin/tenantPlugin like any other
  // request, and so Caddy needs no new route (reverse_proxy passes upgrades through as-is).
  // maxPayload caps a single frame: MediaRecorder timeslices are a few KB, so anything near this is
  // a client fault, not audio.
  await fastify.register(websocket, { options: { maxPayload: 1024 * 1024 } });

  // Better Auth owns /api/auth/* (sign-in, sign-out, reset, magic link). It must be
  // registered before authPlugin's onRequest hook, which 401s anything unauthenticated.
  //
  // Registered as an encapsulated plugin so body parsing is replaced with a raw
  // pass-through *only here*. auth.handler takes a fetch Request and does its own
  // parsing, so re-serialising Fastify's parsed object would be a needless round
  // trip. Global JSON parsing is left exactly as it was.
  await fastify.register(async (instance) => {
    instance.removeAllContentTypeParsers();
    instance.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) => {
      done(null, body);
    });

    instance.route({
      method: ['GET', 'POST'],
      url: '/api/auth/*',
      async handler(request, reply) {
        const url = new URL(request.url, config.BETTER_AUTH_URL);
        const headers = new Headers();
        for (const [key, value] of Object.entries(request.headers)) {
          if (value === undefined) continue;
          if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
          else headers.append(key, value);
        }

        const raw = request.body as Buffer | undefined;
        const response = await auth.handler(
          new Request(url, {
            method: request.method,
            headers,
            body: raw && raw.length > 0 ? new Uint8Array(raw) : undefined,
          }),
        );

        reply.status(response.status);
        response.headers.forEach((value, key) => reply.header(key, value));
        return reply.send(response.body ? await response.text() : null);
      },
    });
  });

  // Auth & tenant middleware
  await fastify.register(authPlugin);
  await fastify.register(tenantPlugin);

  // Routes
  await fastify.register(healthRoutes);
  await fastify.register(promptContractRoutes);
  await fastify.register(tenantRoutes);
  await fastify.register(tenantUserRoutes);
  await fastify.register(aiKeyRoutes);
  await fastify.register(modelConfigRoutes);
  await fastify.register(userSelfRoutes);
  await fastify.register(adminUserRoutes);
  await fastify.register(generateEmailsRoutes);
  await fastify.register(sequencesRoutes);
  await fastify.register(researchRoutes);
  await fastify.register(chatRoutes);
  await fastify.register(coachRoutes);
  await fastify.register(coachHintRoutes);
  await fastify.register(callSessionRoutes);
  await fastify.register(transcribeRoutes);
  await fastify.register(transcribeStreamRoutes);
  await fastify.register(ttsRoutes);
  await fastify.register(ttsStreamRoutes);
  await fastify.register(trainAssetRoutes);
  await fastify.register(assistantRoutes);
  await fastify.register(usageRoutes);
  await fastify.register(reportsRoutes);
  await fastify.register(trainPromptRoutes);
  await fastify.register(aiPromptRoutes);
  await fastify.register(campaignRoutes);
  await fastify.register(capabilityRoutes);
  await fastify.register(buyerSegmentRoutes);
  await fastify.register(accountNoteRoutes);
  await fastify.register(generationFeedbackRoutes);
  await fastify.register(generatePreflightRoutes);
  await fastify.register(generatedEmailsRoutes);
  await fastify.register(campaignChatRoutes);
  await fastify.register(problemReportsRoutes);
  await fastify.register(leadApplicationRoutes);
  await fastify.register(demoRoutes);
  await fastify.register(inviteRoutes);
  await fastify.register(apolloRoutes);

  return fastify;
}

buildApp()
  .then((app) => app.listen({ port: config.PORT, host: '0.0.0.0' }))
  .then(() => {
    // Prompts deploy independently of the app: the pipeline swaps PROMPTS_DIR/current and sends
    // SIGHUP. A signal rather than an HTTP route keeps the reload off the public surface entirely
    // — nothing to expose through Caddy and nothing to authenticate. loadPrompts() rejects an
    // artifact that fails the compiled contract and keeps serving the current one, so a bad
    // reload cannot take the app down.
    const boot = loadPrompts(config.PROMPTS_DIR);
    console.log(
      `🚀 Gateway running on port ${config.PORT} — prompts ${boot.version} (${boot.source})`,
    );
    if (!boot.ok) {
      console.error('⚠ prompts failed to load from PROMPTS_DIR; serving the bundled baseline');
    }

    process.on('SIGHUP', () => {
      const result = loadPrompts(config.PROMPTS_DIR);
      logger.info(result, 'prompts: SIGHUP reload');
    });
  })
  .catch((err: unknown) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
