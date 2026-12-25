import rateLimit from '@fastify/rate-limit';
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify';
import type { BellService } from '../bell/bell-service.js';
import type { CaseService } from '../cases/case-service.js';
import type { ConsoleService } from '../console/console-service.js';
import type { ClaimService } from '../claims/claim-service.js';
import type { CompanionService } from '../companion/companion-service.js';
import type { Db } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';
import { STATION_POLICY, type StationService } from '../station/station-service.js';
import type { ReminderService } from '../reminders/reminder-service.js';
import type {
  StaffContext,
  StaffRole,
  StaffSessionService,
} from '../staff/staff-session-service.js';
import { registerCompanionAssets } from './companion-assets.js';
import { registerSecurityHeaders } from './security-headers.js';
import { registerStaffConsoleAssets } from './staff-console-assets.js';

export type AppDeps = {
  db: Db;
  companion?: CompanionService;
  claims?: ClaimService;
  cases?: CaseService;
  staff?: StaffSessionService;
  reminders?: ReminderService;
  bell?: BellService;
  console?: ConsoleService;
  station?: StationService;
  /** Serve the static staff console pages at /staff (hito B web). */
  staffConsoleAssets?: boolean;
  /** Serve the static companion pages at /c (companion web app). */
  companionAssets?: boolean;
  logLevel?: string;
  /** Requests per minute per client address (ASVS V2.4 anti-automation; abuse scenario A7). */
  rateLimitPerMinute?: number;
  /** Stricter limit for the claim endpoints (A7). */
  claimRateLimitPerMinute?: number;
};

export const SESSION_COOKIE = 'wb_session';
export const STAFF_COOKIE = 'wb_staff';
export const STATION_COOKIE = 'wb_station';

/** Roles that may create a case (D-030) and approve a companion's phone (PROVISIONAL). */
const CASE_CREATORS: readonly StaffRole[] = ['admission', 'clinic_admin'];
/** Who sends a status (Q-29, 22-dec: "ambos" = Admission and nursing). Other roles: PROVISIONAL, no. */
const STATUS_SENDERS: readonly StaffRole[] = ['admission', 'nurse'];
const CLAIM_APPROVERS: readonly StaffRole[] = ['admission', 'desk', 'clinic_admin'];

const DOMAIN_STATUS: Readonly<Record<DomainError['code'], number>> = {
  not_found: 404,
  forbidden: 403,
  invalid_input: 400,
  conflict: 409,
  no_authorization: 409,
  unauthenticated: 401,
  undo_window_closed: 409,
  busy: 503,
};

/** Session cookie: never readable by scripts, never sent cross-site, HTTPS only. */
export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/api; HttpOnly; Secure; SameSite=Strict`;
}

/** Staff cookie: its own name and path, so the companion routes never see it. */
export function staffCookie(token: string, clear = false): string {
  const base = `${STAFF_COOKIE}=${clear ? '' : token}; Path=/api/staff; HttpOnly; Secure; SameSite=Strict`;
  return clear ? `${base}; Max-Age=0` : base;
}

/** Station cookie: its own name and path; it opens one read and nothing else (ADR 0008). */
export function stationCookie(token: string): string {
  const age = STATION_POLICY.tokenDays * 86_400;
  return `${STATION_COOKIE}=${token}; Path=/api/station; HttpOnly; Secure; SameSite=Strict; Max-Age=${String(age)}`;
}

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
      if (err.code === 'busy') void reply.header('retry-after', '5');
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

  if (deps.staffConsoleAssets) registerStaffConsoleAssets(app);
  if (deps.companionAssets) registerCompanionAssets(app);

  const companion = deps.companion;
  if (companion) {
    // The cookie is a bearer secret; the signature of the device key is what makes it useful.
    const companionSession = (req: FastifyRequest) =>
      companion.resolveSession(readCookie(req.headers.cookie, SESSION_COOKIE), {
        method: req.method,
        url: req.url,
        header: req.headers['x-wb-proof'],
      });
    // The server time lets a phone with a wrong clock correct itself and sign again.
    const unauthorised = (reply: FastifyReply) =>
      reply
        .header('x-wb-time', String(Math.floor(Date.now() / 1000)))
        .status(401)
        .send({ error: 'no_access' });
    // F-05. Read-only: a GET never grants, consumes or changes access (RT-04).
    app.get<{ Querystring: { lang?: string } }>('/api/companion/timeline', async (req, reply) => {
      const ctx = await companionSession(req);
      if (!ctx) return unauthorised(reply);
      const q = req.query.lang;
      const lang = q === 'es' || q === 'en' ? q : ctx.language;
      const timeline = await companion.timeline(ctx, lang);
      return reply.send(
        deps.bell ? { ...timeline, bell: await deps.bell.stateFor(ctx) } : timeline,
      );
    });

    // F-08. POST: ringing changes state, so a preview bot or a GET can never ring (RT-04).
    if (deps.bell) {
      const bell = deps.bell;
      app.post('/api/companion/bell', async (req, reply) => {
        const ctx = await companionSession(req);
        if (!ctx) return unauthorised(reply);
        return reply.status(201).send(await bell.ring(ctx));
      });
    }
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
      if (result.status === 'name_mismatch' || result.status === 'blocked') {
        return reply.send(result);
      }
      return reply.status(202).send(result);
    });
    // ADR 0010: which screen to show (invitation or QR), and "No" on an invitation.
    app.post<{ Body: { token?: unknown } }>('/api/claim/info', strict, async (req, reply) =>
      reply.send(await claims.info(req.body.token)),
    );
    app.post<{ Body: { token?: unknown } }>('/api/claim/decline', strict, async (req, reply) => {
      await claims.decline(req.body.token);
      return reply.send({ status: 'declined' });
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
      touch = true,
    ): Promise<StaffContext> => {
      const ctx = await staff.resolve(readCookie(cookieHeader, STAFF_COOKIE), touch);
      if (!ctx) throw new DomainError('unauthenticated');
      if (!roles.includes(ctx.role)) throw new DomainError('forbidden');
      return ctx;
    };

    app.post<{ Body: { code?: unknown } }>('/api/staff/enroll', strictStaff, async (req, reply) => {
      const { sessionToken } = await staff.enroll(req.body.code);
      return reply.header('set-cookie', staffCookie(sessionToken)).send({ status: 'ok' });
    });

    // Sign-in for the shared nursing-station tablet or PC (ADR 0006, PROVISIONAL).
    // First use: the one-use code lets the person choose user name and password.
    app.post<{ Body: { code?: unknown; username?: unknown; password?: unknown } }>(
      '/api/staff/activate',
      strictStaff,
      async (req, reply) => {
        const { code, username, password } = req.body;
        const { sessionToken } = await staff.activate(code, username, password);
        return reply.header('set-cookie', staffCookie(sessionToken)).send({ status: 'ok' });
      },
    );
    app.post<{ Body: { username?: unknown; password?: unknown } }>(
      '/api/staff/login',
      strictStaff,
      async (req, reply) => {
        const { sessionToken } = await staff.login(req.body.username, req.body.password);
        return reply.header('set-cookie', staffCookie(sessionToken)).send({ status: 'ok' });
      },
    );
    // A clinic administrator creates the person beforehand; credentials come at activation.
    app.post<{ Body: { displayName?: unknown; role?: unknown } }>(
      '/api/staff/users',
      async (req, reply) => {
        const ctx = await requireStaff(req.headers.cookie, ['clinic_admin']);
        const created = await staff.createUser(
          ctx.clinicId,
          ctx.staffId,
          req.body.displayName,
          req.body.role,
        );
        return reply.status(201).send(created);
      },
    );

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
        // ADR 0010: when the patient authorised on the tablet, each named contact gets the
        // neutral invitation now. A failed send is shown to Admission, never hidden.
        const wantsInvites =
          claims !== undefined &&
          (req.body.authorization as { channel?: unknown } | undefined)?.channel === 'tablet';
        const invites = [];
        if (wantsInvites) {
          for (const c of created.contacts) {
            invites.push({
              contactId: c.contactId,
              result: await claims.sendInvite(ctx.clinicId, ctx.staffId, c.contactId),
            });
          }
        }
        return reply.status(201).send({ ...created, invites, channel: claims?.channel });
      });
    }

    if (deps.cases) {
      const caseSvc = deps.cases;
      // Q-29: Admission and nursing send statuses. Clinic and person come from the session;
      // the body names catalogue ids plus an optional note of at most 80 characters (D-036).
      app.post<{ Params: { caseId: string }; Body: Record<string, unknown> }>(
        '/api/staff/cases/:caseId/statuses',
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, STATUS_SENDERS);
          const { catalogStatusId, placeOptionId, delayOptionId, note } = req.body;
          const sent = await caseSvc.sendStatus({
            clinicId: ctx.clinicId,
            staffId: ctx.staffId,
            caseId: req.params.caseId,
            catalogStatusId,
            placeOptionId,
            delayOptionId,
            note,
          } as never);
          // D-035: any status from Admission or nursing answers the case's pending Bell.
          const bellAnswered = deps.bell
            ? await deps.bell.answerForCase(
                ctx.clinicId,
                ctx.staffId,
                req.params.caseId,
                sent.eventId,
              )
            : false;
          return reply.status(201).send({ ...sent, bellAnswered });
        },
      );
      app.post<{ Params: { eventId: string } }>(
        '/api/staff/statuses/:eventId/undo',
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, STATUS_SENDERS);
          await caseSvc.undoStatus(ctx.clinicId, ctx.staffId, req.params.eventId);
          return reply.send({ status: 'undone' });
        },
      );
    }

    const bell = deps.bell;
    if (bell) {
      // Read-only list for any staff role; the clinic comes from the session.
      app.get('/api/staff/bell', async (req, reply) => {
        const ctx = await requireStaff(req.headers.cookie, [
          'admission',
          'nurse',
          'desk',
          'clinic_admin',
        ]);
        return reply.send({ pending: await bell.pending(ctx.clinicId) });
      });
      // Only nurses (and the clinic admin) answer; the front desk cannot close a request (D-005).
      app.post<{ Params: { bellId: string }; Body: { statusEventId?: unknown } }>(
        '/api/staff/bell/:bellId/answer',
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, ['nurse', 'clinic_admin']);
          const { statusEventId } = req.body;
          if (typeof statusEventId !== 'string') throw new DomainError('invalid_input');
          await bell.answer(ctx.clinicId, ctx.staffId, req.params.bellId, statusEventId);
          return reply.send({ status: 'answered' });
        },
      );
    }

    if (deps.console) {
      const consoleSvc = deps.console;
      // Read-only snapshot for the staff console; the clinic comes from the session.
      // `?passive=1` is a screen refreshing itself: it does not extend the idle lock.
      app.get<{ Querystring: { passive?: string } }>('/api/staff/console', async (req, reply) => {
        const ctx = await requireStaff(
          req.headers.cookie,
          ['admission', 'nurse', 'desk', 'clinic_admin'],
          req.query.passive !== '1',
        );
        return reply.send(await consoleSvc.snapshot(ctx));
      });
    }

    const stations = deps.station;
    if (stations) {
      // A clinic administrator registers a nursing-station screen (ADR 0008, PROVISIONAL).
      app.post<{ Body: { name?: unknown } }>(
        '/api/staff/stations',
        strictStaff,
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, ['clinic_admin']);
          const issued = await stations.issuePairing(ctx.clinicId, ctx.staffId, req.body.name);
          return reply.status(201).send(issued);
        },
      );
      app.post<{ Params: { stationId: string } }>(
        '/api/staff/stations/:stationId/revoke',
        strictStaff,
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, ['clinic_admin']);
          await stations.revoke(ctx.clinicId, ctx.staffId, req.params.stationId);
          return reply.send({ status: 'ok' });
        },
      );
    }

    const reminders = deps.reminders;
    if (reminders) {
      // Hito B (#2): staff-only. Any role of the clinic; the clinic comes from the session.
      app.get('/api/staff/reminders', async (req, reply) => {
        const ctx = await requireStaff(req.headers.cookie, [
          'admission',
          'nurse',
          'desk',
          'clinic_admin',
        ]);
        return reply.send({ stale: await reminders.staleCases(ctx.clinicId) });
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

      // Hito B (#5): a neutral test message at registration, so a wrong phone shows up
      // while the person is still there. Returns only sent/failed; no content.
      app.post<{ Params: { contactId: string } }>(
        '/api/staff/contacts/:contactId/invite',
        strictStaff,
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, CASE_CREATORS);
          const result = await claims.sendInvite(ctx.clinicId, ctx.staffId, req.params.contactId);
          return reply.send({ result, channel: claims.channel });
        },
      );

      // ADR 0010: the patient withdraws a person by asking staff; access ends at once.
      if (deps.cases) {
        const caseSvc = deps.cases;
        app.post<{ Params: { contactId: string } }>(
          '/api/staff/contacts/:contactId/remove',
          strictStaff,
          async (req, reply) => {
            const ctx = await requireStaff(req.headers.cookie, CLAIM_APPROVERS);
            await caseSvc.removeContact(ctx.clinicId, ctx.staffId, req.params.contactId);
            return reply.send({ status: 'removed' });
          },
        );
      }

      // ADR 0010: Admission has read the note about a contact who declined or failed the name.
      app.post<{ Params: { alertId: string } }>(
        '/api/staff/alerts/:alertId/seen',
        strictStaff,
        async (req, reply) => {
          const ctx = await requireStaff(req.headers.cookie, CASE_CREATORS);
          await claims.markAlertSeen(ctx.clinicId, ctx.staffId, req.params.alertId);
          return reply.send({ status: 'seen' });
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

  const station = deps.station;
  if (station) {
    // The locked console asks one question: how many Bells are pending in MY clinic.
    // The credential is the station's own (ADR 0008); no staff session is involved.
    app.post<{ Body: { code?: unknown } }>(
      '/api/station/pair',
      {
        config: { rateLimit: { max: deps.claimRateLimitPerMinute ?? 10, timeWindow: '1 minute' } },
      },
      async (req, reply) => {
        const { token } = await station.pair(req.body.code);
        return reply.header('set-cookie', stationCookie(token)).send({ status: 'ok' });
      },
    );
    app.get(
      '/api/station/bells',
      { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
      async (req, reply) => {
        const r = await station.pendingBells(readCookie(req.headers.cookie, STATION_COOKIE));
        if (!r) throw new DomainError('unauthenticated');
        return reply.header('cache-control', 'no-store').send(r);
      },
    );
  }

  return app;
}
