import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DomainError } from '../src/domain-errors.js';
import { AuditLog } from '../src/audit/audit.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { buildApp } from '../src/http/app.js';
import { CompanionService } from '../src/companion/companion-service.js';
import * as password from '../src/staff/password.js';
import { StaffSessionService } from '../src/staff/staff-session-service.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

// Counts how often the costly hash really runs.
vi.mock('../src/staff/password.js', async (orig) => {
  const real = await orig<typeof import('../src/staff/password.js')>();
  return {
    ...real,
    hashPassword: vi.fn(real.hashPassword),
    verifyPassword: vi.fn(real.verifyPassword),
  };
});

const db = testDb();
const audit = new AuditLog(testKey());
const svc = new StaffSessionService({ db, audit });
const LIMIT = 3;
const app = await buildApp({
  db,
  companion: new CompanionService(db, new LocalKeyService(testKey()), undefined, NO_PROOF),
  staff: svc,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
  claimRateLimitPerMinute: LIMIT,
});

let clinicId: string;
let adminId: string;
beforeAll(async () => {
  ({ clinicId, staffId: adminId } = await seedClinic(db));
  await db.query("UPDATE staff_user SET role = 'clinic_admin' WHERE id = $1", [adminId]);
});
afterAll(async () => {
  await app.close();
  await db.end();
});

const PW = 'correcto caballo bateria';
const post = (url: string, payload: unknown) =>
  app.inject({ method: 'POST', url, payload: payload as never });

describe('sign-in abuse (the costly hash is protected)', () => {
  it('an invalid, used or expired code never reaches the hash', async () => {
    vi.mocked(password.hashPassword).mockClear();
    const { newSecretToken } = await import('../src/crypto/tokens.js');
    await expect(svc.activate(newSecretToken(), 'prueba.uno', PW)).rejects.toThrow();
    const created = await svc.createUser(clinicId, adminId, 'Persona Prueba', 'nurse');
    const { code } = await svc.issueEnrollment(clinicId, adminId, created.staffId);
    await svc.activate(code, 'prueba.dos', PW);
    expect(password.hashPassword).toHaveBeenCalledTimes(1); // only the valid activation
    await expect(svc.activate(code, 'prueba.tres', PW)).rejects.toThrow(); // used
    expect(password.hashPassword).toHaveBeenCalledTimes(1);
  });

  it('login and activate are rate limited per address before any hashing', async () => {
    vi.mocked(password.verifyPassword).mockClear();
    vi.mocked(password.hashPassword).mockClear();
    const statuses: number[] = [];
    for (let i = 0; i < LIMIT + 3; i++) {
      statuses.push(
        (await post('/api/staff/login', { username: 'no.existe', password: PW })).statusCode,
      );
    }
    expect(statuses.slice(0, LIMIT)).toEqual(Array(LIMIT).fill(403));
    expect(statuses.slice(LIMIT)).toEqual(Array(3).fill(429));
    expect(password.verifyPassword).toHaveBeenCalledTimes(LIMIT);

    const act: number[] = [];
    for (let i = 0; i < LIMIT + 2; i++) {
      act.push(
        (await post('/api/staff/activate', { code: 'x', username: 'a.b.c', password: PW }))
          .statusCode,
      );
    }
    expect(act.slice(LIMIT)).toEqual([429, 429]);
    expect(password.hashPassword).not.toHaveBeenCalled();
  });
});

describe('scrypt limiter: bounded concurrency and bounded queue', () => {
  it('never runs more than max at once, never queues more than maxQueue, refuses the rest', async () => {
    const real = await vi.importActual<typeof import('../src/staff/password.js')>(
      '../src/staff/password.js',
    );
    const MAX = 4;
    const QUEUE = 32;
    const limiter = new real.ScryptLimiter(MAX, QUEUE);
    let active = 0;
    let peak = 0;
    const gates: (() => void)[] = [];
    const task = () =>
      limiter.run(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise<void>((open) => gates.push(open));
        active -= 1;
        return 'done';
      });
    const total = MAX + QUEUE + 14;
    const results = Array.from({ length: total }, () =>
      task().then(
        (v) => v,
        (e: unknown) => (e instanceof DomainError ? e.code : 'other'),
      ),
    );
    // Let the first wave start, then release tasks one wave at a time until all are done.
    await new Promise((r) => setTimeout(r, 20));
    expect(active).toBe(MAX);
    for (let guard = 0; guard < 200 && gates.length > 0; guard++) {
      gates.splice(0).forEach((open) => {
        open();
      });
      await new Promise((r) => setTimeout(r, 5));
    }
    const out = await Promise.all(results);
    expect(peak).toBe(MAX);
    expect(out.filter((x) => x === 'done')).toHaveLength(MAX + QUEUE);
    expect(out.filter((x) => x === 'busy')).toHaveLength(14);
    // After the burst the limiter accepts work again.
    const again = task();
    await new Promise((r) => setTimeout(r, 5));
    gates.splice(0).forEach((open) => {
      open();
    });
    expect(await again).toBe('done');
  });

  it('http: excess work gets 503 with Retry-After, counts as no failed login', async () => {
    const real = await vi.importActual<typeof import('../src/staff/password.js')>(
      '../src/staff/password.js',
    );
    const open = await buildApp({
      db,
      companion: new CompanionService(db, new LocalKeyService(testKey()), undefined, NO_PROOF),
      staff: svc,
      logLevel: 'silent',
      rateLimitPerMinute: 10_000,
      claimRateLimitPerMinute: 10_000,
    });
    const created = await svc.createUser(clinicId, adminId, 'Persona Carga', 'nurse');
    const { code } = await svc.issueEnrollment(clinicId, adminId, created.staffId);
    await svc.activate(code, 'carga.uno', PW);
    real.setScryptLimits(1, 0);
    try {
      const calls = await Promise.all(
        Array.from({ length: 6 }, () =>
          open.inject({
            method: 'POST',
            url: '/api/staff/login',
            payload: { username: 'carga.uno', password: 'mala contraseña larga' },
          }),
        ),
      );
      const busy = calls.filter((r) => r.statusCode === 503);
      expect(busy.length).toBeGreaterThan(0);
      expect(busy[0]!.headers['retry-after']).toBe('5');
      expect(busy[0]!.json()).toEqual({ error: 'busy' });
      // Refused work is not a wrong password: it must not lock the account.
      const row = await db.query<{ failed_logins: number }>(
        'SELECT failed_logins FROM staff_user WHERE id = $1',
        [created.staffId],
      );
      expect(row.rows[0]!.failed_logins).toBe(calls.length - busy.length);
    } finally {
      real.setScryptLimits(4, 32);
      await open.close();
    }
  });
});
