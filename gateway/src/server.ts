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
import { researchRoutes } from './routes/ai/research.js';
import { chatRoutes } from './routes/ai/chat.js';
import { coachRoutes } from './routes/ai/coach.js';
import { transcribeRoutes } from './routes/ai/transcribe.js';
import { ttsRoutes } from './routes/ai/tts.js';
import { usageRoutes } from './routes/usage/index.js';
import { reportsRoutes } from './routes/reports/index.js';
import { trainPromptRoutes } from './routes/train-prompts/index.js';
import { campaignRoutes } from './routes/campaigns/index.js';
import { campaignChatRoutes } from './routes/ai/campaign-chat.js';

const app = Fastify({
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
  await app.register(errorHandler);

  // Security
  await app.register(cors, {
    origin: config.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await app.register(helmet);
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  });
  await app.register(multipart, {
    limits: {
      fileSize: 25 * 1024 * 1024, // 25MB max audio
    },
  });

  // Auth & tenant middleware
  await app.register(authPlugin);
  await app.register(tenantPlugin);

  // Routes
  await app.register(healthRoutes);
  await app.register(tenantRoutes);
  await app.register(tenantUserRoutes);
  await app.register(aiKeyRoutes);
  await app.register(userSelfRoutes);
  await app.register(adminUserRoutes);
  await app.register(generateEmailsRoutes);
  await app.register(researchRoutes);
  await app.register(chatRoutes);
  await app.register(coachRoutes);
  await app.register(transcribeRoutes);
  await app.register(ttsRoutes);
  await app.register(usageRoutes);
  await app.register(reportsRoutes);
  await app.register(trainPromptRoutes);
  await app.register(campaignRoutes);
  await app.register(campaignChatRoutes);

  return app;
}

buildApp()
  .then(async () => {
    await app.listen({ port: config.PORT, host: '0.0.0.0' });
    app.log.info(`🚀 Gateway running on port ${config.PORT}`);
  })
  .catch((err: unknown) => {
    app.log.error(err, 'Failed to start server:');
    process.exit(1);
  });
