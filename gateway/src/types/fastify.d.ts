import 'fastify';
import type { TenantContext, UserContext } from './index.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: UserContext;
    tenant: TenantContext;
  }
}
