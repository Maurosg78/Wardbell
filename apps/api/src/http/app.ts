import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { CaseService } from '../cases/case-service.js';
import type { ClaimService } from '../claims/claim-service.js';
import type { CompanionService } from '../companion/companion-service.js';
import type { Db } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';
import type {
  StaffContext,
  StaffRole,
  StaffSessionService,
} from '../staff/staff-session-service.js';
import { registerSecurityHeaders } from './security-headers.js';

export type AppDeps = {
  db: Db;
  companion?: CompanionService;
  claims?: ClaimService;
  cases?: CaseService;
  staff?: StaffSessionService;
  logLevel?: string;
  /** Requests per minute per client address (ASVS V2.4 anti-automation; abuse scenario A7). */
  rateLimitPerMinute?: number;
  /** Stricter limit for the claim endpoints (A7). */
  claimRateLimitPerMinute?: number;
};

export const SESSION_COOKIE = 'wb_session';
export const STAFF_COOKIE = 'wb_staff';

const COOKIE_CIPHER = 'aes-256-gcm';
const COOKIE_IV_BYTES = 12;
const COOKIE_KEY = Buffer.from(process.env.COOKIE_ENC_KEY ?? '', 'base64');

function encryptCookieValue(value: string): string {
  if (COOKIE_KEY.length !== 32) throw new Error('COOKIE_ENC_KEY must be a base64-encoded 32-byte key');
  const iv = randomBytes(COOKIE_IV_BYTES);
  const cipher = createCipheriv(COOKIE_CIPHER, COOKIE_KEY, iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString('base64url');
}

function decryptCookieValue(value: string): string | undefined {
  try {
    if (COOKIE_KEY.length !== 32) throw new Error('COOKIE_ENC_KEY must be a base64-encoded 32-byte key');
    const raw = Buffer.from(value, 'base64url');
    if (raw.length <= COOKIE_IV_BYTES + 16) return undefined;
    const iv = raw.subarray(0, COOKIE_IV_BYTES);
    const tag = raw.subarray(COOKIE_IV_BYTES, COOKIE_IV_BYTES + 16);
    const ciphertext = raw.subarray(COOKIE_IV_BYTES + 16);
    const decipher = createDecipheriv(COOKIE_CIPHER, COOKIE_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return undefined;
  }
}

/** Roles that may create a case (D-030) and approve a companion's phone (PROVISIONAL). */
const CASE_CREATORS: readonly StaffRole[] = ['admission', 'clinic_admin'];
const CLAIM_APPROVERS: readonly StaffRole[] = ['admission', 'desk', 'clinic_admin'];

const DOMAIN_STATUS: Readonly<Record<DomainError['code'], number>> = {
  not_found: 404,
  forbidden: 403,
  invalid_input: 400,
  conflict: 409,
  no_authorization: 409,
  unauthenticated: 401,
  undo_window_closed: 409,
};

/** Session cookie: never readable by scripts, never sent cross-site, HTTPS only. */
export function sessionCookie(token: string): string {
  const encrypted = encryptCookieValue(token);
  return `${SESSION_COOKIE}=${encrypted}; Path=/api; HttpOnly; Secure; SameSite=Strict`;
}

/** Staff cookie: its own name and path, so the companion routes never see it. */
export function staffCookie(token: string, clear = false): string {
  const base = `${STAFF_COOKIE}=${clear ? '' : token}; Path=/api/staff; HttpOnly; Secure; SameSite=Strict`;
  return clear ? `${base}; Max-Age=0` : base;
}

/** Minimal cookie reader; avoids a dependency for one header. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      const raw = part.slice(eq + 1).trim();
      if (name === SESSION_COOKIE) return decryptCookieValue(raw);
      return raw;
    }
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

  const claims = deps.claims;
  if (claims) {
    // F-02. POST only: opening a link or a preview bot never reaches these (RT-04, A8).
    const strict = {
      config: { rateLimit: { max: deps.claimRateLimitPerMinute ?? 10, timeWindow: '1 minute' } },
    };
    app.post('/api/claim/request', strict, async (req, reply) => {
      const result = await claims.requestClaim(req.body as never);
      if (result.status === 'linked') {
        return reply
          .header('set-cookie', sessionCookie(result.sessionToken))
          .send({ status: 'linked' });
      }
      return reply.status(202).send(result);
    });
    app.post<{ Body: { requestSecret?: unknown } }>(
      '/api/claim/poll',
      strict,
      async (req, reply) => {
        const result = await claims.poll(req.body.requestSecret);
        if (result.status === 'linked') {
          return reply
            .header('set-cookie', sessionCookie(result.sessionToken))
            .send({ status: 'linked' });
        }
        return reply.status(result.status === 'closed' ? 410 : 202).send(result);
      },
    );
  }

  const staff = deps.staff;
  if (staff) {
    const strictStaff = {
      config: { rateLimit: { max: deps.claimRateLimitPerMinute ?? 10, timeWindow: '1 minute' } },
    };
    const requireStaff = async (
      cookieHeader: string | undefined,
      roles: readonly StaffRole[],
    ): Promise<StaffContext> => {
      const ctx = await staff.resolve(readCookie(cookieHeader, STAFF_COOKIE));
      if (!ctx) throw new DomainError('unauthenticated');
      if (!roles.includes(ctx.role)) throw new DomainError('forbidden');
      return ctx;
    };

    app.post<{ Body: { code?: unknown } }>('/api/staff/enroll', strictStaff, async (req, reply) => {
      const { sessionToken } = await staff.enroll(req.body.code);
      return reply.header('set-cookie', staffCookie(sessionToken)).send({ status: 'ok' });
    });

    // Provisioning (PROVISIONAL): a clinic administrator issues a one-use code for a
    // person of their own clinic and hands it over in person. Shown once.
    app.post<{ Body: { staffId?: unknown } }>(
      '/api/staff/enrollments',
      strictStaff,
      async (req, reply) => {
        const ctx = await requireStaff(req.headers.cookie, ['clinic_admin']);
        if (typeof req.body.staffId !== 'string') throw new DomainError('invalid_input');
        const issued = await staff.issueEnrollment(ctx.clinicId, ctx.staffId, req.body.staffId);
        return reply.status(201).send(issued);
      },
    );

    app.post('/api/staff/logout', async (req, reply) => {
      await staff.logout(readCookie(req.headers.cookie, STAFF_COOKIE));
      return reply.header('set-cookie', staffCookie('', true)).send({ status: 'ok' });
    });

    const cases = deps.cases;
    if (cases) {
      // D-030: whoever is in Admission creates the case. The clinic and the
      // person always come from the session, never from the body.
      app.post<{ Body: Record<string, unknown> }>('/api/staff/cases', async (req, reply) => {
        const ctx = await requireStaff(req.headers.cookie, CASE_CREATORS);
        const created = await cases.createCase({
          ...(req.body as object),
          clinicId: ctx.clinicId,
          staffId: ctx.staffId,
        } as never);
        return reply.status(201).send(created);
      });
    }

    if (claims) {
      app.post<{ Params: { contactId: string } }>(
        '/api/staff/contacts/:contactId/claim-qr',
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, CLAIM_APPROVERS);
          return reply.send(await claims.issueQr(ctx.clinicId, ctx.staffId, req.params.contactId));
        },
      );

      app.post<{ Body: { claimTokenId?: unknown; shortCode?: unknown } }>(
        '/api/staff/claims/approve',
        strictStaff,
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, CLAIM_APPROVERS);
          const { claimTokenId, shortCode } = req.body;
          if (typeof claimTokenId !== 'string' || typeof shortCode !== 'string') {
            throw new DomainError('invalid_input');
          }
          await claims.approve(ctx.clinicId, ctx.staffId, claimTokenId, shortCode);
          return reply.send({ status: 'approved' });
        },
      );
    }
  }

  return app;
}
