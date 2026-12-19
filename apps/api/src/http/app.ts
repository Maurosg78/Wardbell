import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { Db } from '../db/pool.js';
import { registerSecurityHeaders } from './security-headers.js';

export type AppDeps = {
  db: Db;
  logLevel?: string;
  /** Requests per minute per client address (ASVS V2.4 anti-automation; abuse scenario A7). */
  rateLimitPerMinute?: number;
};

/**
 * Builds the HTTP app. Logs never include request bodies, query strings,
 * headers or tokens: only method, route pattern, status and timing.
 */
export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    trustProxy: false,
    logger: {
      level: deps.logLevel ?? 'info',
      serializers: {
        req: (req) => ({ method: req.method, route: req.routeOptions.url ?? 'unmatched' }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    },
    genReqId: () => crypto.randomUUID(),
  });

  registerSecurityHeaders(app);

  // Global limit: every route is rate-limited, including /health.
  // Awaited so that every route declared below gets the limit.
  await app.register(rateLimit, {
    global: true,
    max: deps.rateLimitPerMinute ?? 120,
    timeWindow: '1 minute',
  });

  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    const code = 'statusCode' in err ? err.statusCode : undefined;
    const status = typeof code === 'number' && code >= 400 && code < 500 ? code : 500;
    if (status >= 500) req.log.error({ errName: err.name }, 'request failed');
    // Never echo internal details to the client.
    const error =
      status >= 500 ? 'internal_error' : status === 429 ? 'rate_limited' : 'bad_request';
    void reply.status(status).send({ error });
  });

  app.setNotFoundHandler((_req, reply) => {
    void reply.status(404).send({ error: 'not_found' });
  });

  app.get('/health', async (_req, reply) => {
    await deps.db.query('SELECT 1');
    return reply.send({ status: 'ok' });
  });

  return app;
}
