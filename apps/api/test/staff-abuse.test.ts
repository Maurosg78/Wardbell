import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { buildApp } from '../src/http/app.js';
import { CompanionService } from '../src/companion/companion-service.js';
import * as password from '../src/staff/password.js';
import { StaffSessionService } from '../src/staff/staff-session-service.js';
import { seedClinic, testDb, testKey } from './helpers.js';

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
  companion: new CompanionService(db, new LocalKeyService(testKey())),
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

describe('concurrency cap', () => {
  it('many simultaneous hashes all finish correctly', async () => {
    const real = await vi.importActual<typeof import('../src/staff/password.js')>(
      '../src/staff/password.js',
    );
    const hashes = await Promise.all(Array.from({ length: 10 }, () => real.hashPassword(PW)));
    expect(new Set(hashes).size).toBe(10);
    expect(await real.verifyPassword(PW, hashes[0]!)).toBe(true);
  });
});
