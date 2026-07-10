import pino from 'pino';
import { config } from '../config.js';

export const logger = pino({
  level: config.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: {
    paths: [
      // Tenant AI keys submitted via PUT /tenants/:id/ai-keys
      'req.body.openaiApiKey',
      'req.body.chatApiKey',
      'req.body.apolloKey',
      // Encrypted-at-rest columns, in case a tenant_ai_keys row is logged
      '*.openai_key_enc',
      '*.chat_api_key_enc',
      '*.apollo_key_enc',
      // Auth secrets
      'req.headers.authorization',
      '*.password',
    ],
    censor: '[REDACTED]',
  },
  transport:
    config.NODE_ENV !== 'production'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
});
