import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import { config } from './config.js';
import { errorHandler } from './plugins/error-handler.js';
import { authPlugin } from './plugins/auth.plugin.js';
import { tenantPlugin } from './plugins/tenant.plugin.js';
import { healthRoutes } from './routes/health.js';
import { tenantRoutes, tenantUserRoutes, aiKeyRoutes, adminUserRoutes, userSelfRoutes } from './routes/tenants/index.js';
import { generateEmailsRoutes } from './routes/ai/generate-emails.js';
import { sequencesRoutes } from './routes/ai/sequences.js';
import { researchRoutes } from './routes/ai/research.js';
import { chatRoutes } from './routes/ai/chat.js';
import { coachRoutes } from './routes/ai/coach.js';
import { callSessionRoutes } from './routes/ai/call-sessions.js';
import { transcribeRoutes } from './routes/ai/transcribe.js';
import { ttsRoutes } from './routes/ai/tts.js';
import { realtimeRoutes } from './routes/ai/realtime.js';
import { assistantRoutes } from './routes/ai/assistant.js';
import { usageRoutes } from './routes/usage/index.js';
import { reportsRoutes } from './routes/reports/index.js';
import { trainPromptRoutes } from './routes/train-prompts/index.js';
import { aiPromptRoutes } from './routes/ai-prompts/index.js';
import { campaignRoutes } from './routes/campaigns/index.js';
import { campaignChatRoutes } from './routes/ai/campaign-chat.js';
import { apolloRoutes } from './routes/apollo/index.js';
import { problemReportsRoutes } from './routes/problem-reports/index.js';
import { agentRoutes } from './routes/agents/index.js';
import { replyWebhookRoutes } from './routes/webhooks/replies.js';
import { mailboxRoutes } from './routes/mailbox/index.js';
import { teleprompterRoutes } from './routes/ai/teleprompter.js';
import { unsubscribeRoutes } from './routes/unsubscribe.js';
import { startAgentScheduler } from './services/agent-scheduler.service.js';

const fastify = Fastify({
  logger: {
    level: config.NODE_ENV === 'production' ? 'info' : 'debug',
    transport:
      config.NODE_ENV !== 'production'
        ? { target: 'pino-pretty', options: { colorize: true } }
        : undefined,
  },
});

async function buildApp() {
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

  // Auth & tenant middleware
  await fastify.register(authPlugin);
  await fastify.register(tenantPlugin);

  // Routes
  await fastify.register(healthRoutes);
  await fastify.register(tenantRoutes);
  await fastify.register(tenantUserRoutes);
  await fastify.register(aiKeyRoutes);
  await fastify.register(userSelfRoutes);
  await fastify.register(adminUserRoutes);
  await fastify.register(generateEmailsRoutes);
  await fastify.register(sequencesRoutes);
  await fastify.register(researchRoutes);
  await fastify.register(chatRoutes);
  await fastify.register(coachRoutes);
  await fastify.register(callSessionRoutes);
  await fastify.register(transcribeRoutes);
  await fastify.register(ttsRoutes);
  await fastify.register(realtimeRoutes);
  await fastify.register(assistantRoutes);
  await fastify.register(usageRoutes);
  await fastify.register(reportsRoutes);
  await fastify.register(trainPromptRoutes);
  await fastify.register(aiPromptRoutes);
  await fastify.register(campaignRoutes);
  await fastify.register(campaignChatRoutes);
  await fastify.register(problemReportsRoutes);
  await fastify.register(apolloRoutes);
  await fastify.register(agentRoutes);
  await fastify.register(replyWebhookRoutes);
  await fastify.register(mailboxRoutes);
  await fastify.register(teleprompterRoutes);
  await fastify.register(unsubscribeRoutes);

  return fastify;
}

buildApp()
  .then((app) => app.listen({ port: config.PORT, host: '0.0.0.0' }))
  .then(() => {
    console.log(`🚀 Gateway running on port ${config.PORT}`);
    startAgentScheduler();
  })
  .catch((err: unknown) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
