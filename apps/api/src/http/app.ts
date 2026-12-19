import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { CompanionService } from '../companion/companion-service.js';
import type { Db } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';
import { registerSecurityHeaders } from './security-headers.js';

export type AppDeps = {
  db: Db;
  companion?: CompanionService;
  logLevel?: string;
  /** Requests per minute per client address (ASVS V2.4 anti-automation; abuse scenario A7). */
  rateLimitPerMinute?: number;
};

export const SESSION_COOKIE = 'wb_session';

const DOMAIN_STATUS: Readonly<Record<DomainError['code'], number>> = {
  not_found: 404,
  forbidden: 403,
  invalid_input: 400,
  conflict: 409,
  no_authorization: 409,
  undo_window_closed: 409,
};

/** Minimal cookie reader; avoids a dependency for one header. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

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
    if (err instanceof DomainError) {
      void reply.status(DOMAIN_STATUS[err.code]).send({ error: err.code });
      return;
    }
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

  const companion = deps.companion;
  if (companion) {
    // F-05. Read-only: a GET never grants, consumes or changes access (RT-04).
    app.get<{ Querystring: { lang?: string } }>('/api/companion/timeline', async (req, reply) => {
      const ctx = await companion.resolveSession(readCookie(req.headers.cookie, SESSION_COOKIE));
      if (!ctx) return reply.status(401).send({ error: 'no_access' });
      const q = req.query.lang;
      const lang = q === 'es' || q === 'en' ? q : ctx.language;
      return reply.send(await companion.timeline(ctx, lang));
    });
  }

  return app;
}
