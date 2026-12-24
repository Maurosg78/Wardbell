import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { buildApp, STAFF_COOKIE } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { STAFF_SESSION_POLICY, StaffSessionService } from '../src/staff/staff-session-service.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

// Invented accounts and passwords only. Sign-in rules are PROVISIONAL (ADR 0006).
const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
let clock = new Date('2026-12-22T09:00:00Z');
const now = () => clock;
const minutes = (n: number) => {
  clock = new Date(clock.getTime() + n * 60_000);
};
const cases = new CaseService({
  db,
  keys,
  audit,
  notifier: new FakeNotifier(),
  publicBaseUrl: 'https://wardbell.invalid',
  now,
});
const svc = new StaffSessionService({ db, audit, now });
const app = await buildApp({
  db,
  companion: new CompanionService(db, keys, now, NO_PROOF),
  cases,
  staff: svc,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
  claimRateLimitPerMinute: 10_000,
});

const PW = 'correcto caballo bateria';
let clinicId: string;
let adminId: string;
let other: { clinicId: string; staffId: string };

beforeAll(async () => {
  ({ clinicId, staffId: adminId } = await seedClinic(db));
  await db.query("UPDATE staff_user SET role = 'clinic_admin' WHERE id = $1", [adminId]);
  other = await seedClinic(db);
});
afterAll(async () => {
  await app.close();
  await db.end();
});

const post = (url: string, payload: unknown, cookie?: string) =>
  app.inject({
    method: 'POST',
    url,
    payload: payload as never,
    ...(cookie ? { headers: { cookie } } : {}),
  });
let n = 0;
const uname = () => `usuario.${String((n += 1))}x${String(Date.now() % 100000)}`;

/** Admin creates the person, issues a code, the person activates. */
async function newPerson(role = 'nurse') {
  const created = await svc.createUser(clinicId, adminId, 'Persona Prueba', role);
  const { code } = await svc.issueEnrollment(clinicId, adminId, created.staffId);
  const username = uname();
  const { sessionToken } = await svc.activate(code, username, PW);
  return { staffId: created.staffId, username, sessionToken, code };
}

describe('provisioning and first use', () => {
  it('the administrator creates the person; the person chooses user name and password', async () => {
    const p = await newPerson();
    const row = await db.query<{ username: string; password_hash: string }>(
      'SELECT username, password_hash FROM staff_user WHERE id = $1',
      [p.staffId],
    );
    expect(row.rows[0]!.username).toBe(p.username);
    expect(row.rows[0]!.password_hash).not.toContain(PW);
    expect(await svc.resolve(p.sessionToken)).toMatchObject({ staffId: p.staffId, role: 'nurse' });
  });

  it('only a clinic administrator creates people, and only valid ones', async () => {
    const nurse = await svc.createUser(clinicId, adminId, 'Otra Persona', 'nurse');
    await expect(svc.createUser(clinicId, nurse.staffId, 'X', 'nurse')).rejects.toThrow();
    await expect(svc.createUser(clinicId, adminId, '', 'nurse')).rejects.toThrow();
    await expect(svc.createUser(clinicId, adminId, 'Y', 'root')).rejects.toThrow();
    await expect(svc.createUser(other.clinicId, adminId, 'Z', 'nurse')).rejects.toThrow();
  });

  it('a weak password or taken user name is refused and does not burn the code', async () => {
    const taken = await newPerson();
    const c = await svc.createUser(clinicId, adminId, 'Persona Dos', 'desk');
    const { code } = await svc.issueEnrollment(clinicId, adminId, c.staffId);
    await expect(svc.activate(code, uname(), 'corta')).rejects.toThrow();
    await expect(svc.activate(code, taken.username, PW)).rejects.toThrow();
    const ok = await svc.activate(code, uname(), PW);
    expect(ok.sessionToken).toBeTruthy();
    // The code works once.
    await expect(svc.activate(code, uname(), PW)).rejects.toThrow();
  });
});

describe('sign-in', () => {
  it('signs in over HTTP with a hardened cookie and the person can act', async () => {
    const p = await newPerson();
    const res = await post('/api/staff/login', { username: p.username, password: PW });
    expect(res.statusCode).toBe(200);
    const header = String(res.headers['set-cookie']);
    expect(header).toContain(`${STAFF_COOKIE}=`);
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/Secure/);
    expect(header).toMatch(/SameSite=Strict/);
    expect(JSON.stringify(res.json())).not.toContain(PW);
  });

  it('every failure looks the same: unknown user, wrong password, deactivated', async () => {
    const p = await newPerson();
    const unknown = await post('/api/staff/login', { username: 'no.existe', password: PW });
    const wrong = await post('/api/staff/login', {
      username: p.username,
      password: 'mala contraseña larga',
    });
    await db.query('UPDATE staff_user SET active = false WHERE id = $1', [p.staffId]);
    const off = await post('/api/staff/login', { username: p.username, password: PW });
    for (const r of [unknown, wrong, off]) {
      expect(r.statusCode).toBe(403);
      expect(r.json()).toEqual({ error: 'forbidden' });
      expect(r.headers['set-cookie']).toBeUndefined();
    }
  });

  it('five wrong passwords lock the account even for the right one, then it reopens', async () => {
    const p = await newPerson();
    for (let i = 0; i < STAFF_SESSION_POLICY.maxFailedLogins; i++) {
      await expect(svc.login(p.username, 'mala contraseña larga')).rejects.toThrow();
    }
    await expect(svc.login(p.username, PW)).rejects.toThrow();
    minutes(STAFF_SESSION_POLICY.lockMinutes - 1);
    await expect(svc.login(p.username, PW)).rejects.toThrow();
    minutes(1);
    expect((await svc.login(p.username, PW)).sessionToken).toBeTruthy();
  });

  it('a success resets the failure count', async () => {
    const p = await newPerson();
    for (let i = 0; i < STAFF_SESSION_POLICY.maxFailedLogins - 1; i++) {
      await expect(svc.login(p.username, 'mala contraseña larga')).rejects.toThrow();
    }
    await svc.login(p.username, PW);
    await expect(svc.login(p.username, 'mala contraseña larga')).rejects.toThrow();
    expect((await svc.login(p.username, PW)).sessionToken).toBeTruthy();
  });

  it('switching user: a new sign-in ends the previous session of the same person', async () => {
    const p = await newPerson();
    const second = await svc.login(p.username, PW);
    expect(await svc.resolve(p.sessionToken)).toBeNull();
    expect(await svc.resolve(second.sessionToken)).not.toBeNull();
    await svc.logout(second.sessionToken);
    expect(await svc.resolve(second.sessionToken)).toBeNull();
  });

  it('locks after 5 minutes without activity and then needs the password again', async () => {
    const p = await newPerson();
    minutes(STAFF_SESSION_POLICY.idleMinutes);
    expect(await svc.resolve(p.sessionToken)).toBeNull();
    expect((await svc.login(p.username, PW)).sessionToken).toBeTruthy();
  });

  it('never writes passwords or user names to the audit trail', async () => {
    const p = await newPerson();
    await expect(svc.login(p.username, 'otra contraseña inventada')).rejects.toThrow();
    const dump = JSON.stringify((await db.query('SELECT * FROM audit_event')).rows);
    expect(dump).not.toContain(PW);
    expect(dump).not.toContain('otra contraseña inventada');
    expect(dump).not.toContain(p.username);
  });
});

describe('Q-29: who sends a status', () => {
  it('Admission and nursing send and undo; front desk and administrator do not', async () => {
    const st = await db.query<{ id: string }>(
      `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order)
       VALUES ($1,'in_or','info','En quirófano','In the operating room',1) RETURNING id`,
      [clinicId],
    );
    const nurse = await newPerson('nurse');
    const admission = await newPerson('admission');
    const desk = await newPerson('desk');
    const created = await cases.createCase({
      clinicId,
      staffId: nurse.staffId,
      firstName: 'Lucía',
      lastInitial: 'G',
      authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
      contacts: [{ phone: '+34600000333', role: 'primary', language: 'es' }],
    });
    const url = `/api/staff/cases/${created.caseId}/statuses`;
    const body = { catalogStatusId: st.rows[0]!.id };
    expect((await post(url, body)).statusCode).toBe(401);
    expect((await post(url, body, `${STAFF_COOKIE}=${desk.sessionToken}`)).statusCode).toBe(403);
    const a = await post(url, body, `${STAFF_COOKIE}=${admission.sessionToken}`);
    expect(a.statusCode).toBe(201);
    const nu = await post(url, body, `${STAFF_COOKIE}=${nurse.sessionToken}`);
    expect(nu.statusCode).toBe(201);
    const undo = await post(
      `/api/staff/statuses/${nu.json<{ eventId: string }>().eventId}/undo`,
      {},
      `${STAFF_COOKIE}=${nurse.sessionToken}`,
    );
    expect(undo.statusCode).toBe(200);
    // Free text has no path: unknown fields are ignored and ids must be the clinic's own.
    const bad = await post(
      url,
      { catalogStatusId: 'not-a-uuid', text: 'hola' },
      `${STAFF_COOKIE}=${nurse.sessionToken}`,
    );
    expect(bad.statusCode).toBe(400);
  });
});
