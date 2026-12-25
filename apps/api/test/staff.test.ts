import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { ClaimService } from '../src/claims/claim-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { DomainError } from '../src/domain-errors.js';
import { buildApp, STAFF_COOKIE } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { STAFF_SESSION_POLICY, StaffSessionService } from '../src/staff/staff-session-service.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
let clock = new Date('2026-12-22T09:00:00Z');
const now = () => clock;
const minutes = (n: number) => {
  clock = new Date(clock.getTime() + n * 60_000);
};
const base = {
  db,
  keys,
  audit,
  notifier: new FakeNotifier(),
  publicBaseUrl: 'https://wardbell.invalid',
  now,
};
const staffSvc = new StaffSessionService({ db, audit, now });
const app = await buildApp({
  db,
  companion: new CompanionService(db, keys, now, NO_PROOF),
  claims: new ClaimService(base),
  cases: new CaseService(base),
  staff: staffSvc,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
  claimRateLimitPerMinute: 10_000,
});

let clinicId: string;
let admission: string;
let other: { clinicId: string; staffId: string };
const ids: Record<'admin' | 'nurse' | 'desk', string> = { admin: '', nurse: '', desk: '' };

async function addStaff(role: string, name: string, clinic = clinicId): Promise<string> {
  const r = await db.query<{ id: string }>(
    'INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1, $2, $3) RETURNING id',
    [clinic, role, name],
  );
  return r.rows[0]!.id;
}

beforeAll(async () => {
  ({ clinicId, staffId: admission } = await seedClinic(db));
  other = await seedClinic(db);
  ids.admin = await addStaff('clinic_admin', 'Admin Prueba');
  ids.nurse = await addStaff('nurse', 'Enfermera Prueba');
  ids.desk = await addStaff('desk', 'Mostrador Prueba');
});

afterAll(async () => {
  await app.close();
  await db.end();
});

const post = (url: string, payload: unknown, cookie?: string) =>
  app.inject({
    method: 'POST',
    url,
    payload: payload as object,
    ...(cookie ? { headers: { cookie: `${STAFF_COOKIE}=${cookie}` } } : {}),
  });

async function sessionFor(staffId: string): Promise<string> {
  const { code } = await staffSvc.issueEnrollment(clinicId, ids.admin, staffId);
  return (await staffSvc.enroll(code)).sessionToken;
}

const expectDomain = async (p: Promise<unknown>, code: DomainError['code']) => {
  await expect(p).rejects.toSatisfy((e) => e instanceof DomainError && e.code === code);
};

describe('staff enrolment and session (hito A, provisional)', () => {
  it('only a clinic administrator of the same clinic can issue a one-use code', async () => {
    await expectDomain(staffSvc.issueEnrollment(clinicId, admission, ids.nurse), 'forbidden');
    await expectDomain(staffSvc.issueEnrollment(clinicId, ids.nurse, ids.desk), 'forbidden');
    await expectDomain(staffSvc.issueEnrollment(other.clinicId, ids.admin, ids.desk), 'forbidden');
    await expectDomain(staffSvc.issueEnrollment(clinicId, ids.admin, other.staffId), 'not_found');
  });

  it('the code works once, expires and a newer code replaces the older one', async () => {
    const first = await staffSvc.issueEnrollment(clinicId, ids.admin, admission);
    await staffSvc.enroll(first.code);
    await expectDomain(staffSvc.enroll(first.code), 'forbidden');

    const expiring = await staffSvc.issueEnrollment(clinicId, ids.admin, admission);
    minutes(STAFF_SESSION_POLICY.enrollmentMinutes);
    await expectDomain(staffSvc.enroll(expiring.code), 'forbidden');

    const older = await staffSvc.issueEnrollment(clinicId, ids.admin, admission);
    const newer = await staffSvc.issueEnrollment(clinicId, ids.admin, admission);
    await expectDomain(staffSvc.enroll(older.code), 'forbidden');
    await staffSvc.enroll(newer.code);
    await expectDomain(staffSvc.enroll('not a code'), 'forbidden');
    await expectDomain(staffSvc.enroll(undefined), 'forbidden');
  });

  it('locks after the idle time, activity extends it, and the hard limit always ends it', async () => {
    const token = await sessionFor(admission);
    expect(await staffSvc.resolve(token)).toMatchObject({ staffId: admission, role: 'admission' });
    minutes(STAFF_SESSION_POLICY.idleMinutes - 1);
    expect(await staffSvc.resolve(token)).not.toBeNull();
    minutes(STAFF_SESSION_POLICY.idleMinutes - 1);
    expect(await staffSvc.resolve(token)).not.toBeNull();
    minutes(STAFF_SESSION_POLICY.idleMinutes);
    expect(await staffSvc.resolve(token)).toBeNull();

    const busy = await sessionFor(admission);
    for (let spent = 0; spent < STAFF_SESSION_POLICY.absoluteMinutes; spent += 4) {
      minutes(4);
      const ctx = await staffSvc.resolve(busy);
      if (spent + 4 >= STAFF_SESSION_POLICY.absoluteMinutes) expect(ctx).toBeNull();
    }
    expect(await staffSvc.resolve(busy)).toBeNull();
  });

  it('one session per person, logout, and deactivation end access at once', async () => {
    const first = await sessionFor(ids.desk);
    const second = await sessionFor(ids.desk);
    expect(await staffSvc.resolve(first)).toBeNull();
    expect(await staffSvc.resolve(second)).not.toBeNull();

    await staffSvc.logout(second);
    expect(await staffSvc.resolve(second)).toBeNull();
    await staffSvc.logout(undefined);

    const third = await sessionFor(ids.desk);
    await db.query('UPDATE staff_user SET active = false WHERE id = $1', [ids.desk]);
    expect(await staffSvc.resolve(third)).toBeNull();
    await db.query('UPDATE staff_user SET active = true WHERE id = $1', [ids.desk]);
    // Reactivating the account does not bring the old cookie back.
    expect(await staffSvc.resolve(third)).toBeNull();
  });

  it('deactivation revokes sessions and codes even if nobody resolves them in between', async () => {
    const person = await addStaff('admission', 'Baja Prueba');
    const token = await sessionFor(person);
    const pending = await staffSvc.issueEnrollment(clinicId, ids.admin, person);
    await db.query('UPDATE staff_user SET active = false WHERE id = $1', [person]);
    await db.query('UPDATE staff_user SET active = true WHERE id = $1', [person]);
    expect(await staffSvc.resolve(token)).toBeNull();
    await expectDomain(staffSvc.enroll(pending.code), 'forbidden');
    const live = await db.query(
      'SELECT 1 FROM staff_session WHERE staff_id = $1 AND revoked_at IS NULL',
      [person],
    );
    expect(live.rowCount).toBe(0);
    // A fresh code after the reactivation works normally.
    expect(await staffSvc.resolve(await sessionFor(person))).not.toBeNull();
  });

  it('keeps exactly one live session per person under concurrent issues and enrolments', async () => {
    const person = await addStaff('admission', 'Concurrente Prueba');
    const live = async () =>
      (
        await db.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM staff_session WHERE staff_id = $1 AND revoked_at IS NULL',
          [person],
        )
      ).rows[0]!.n;

    // Many rounds of: two codes issued at once, every code then redeemed at once.
    for (let round = 0; round < 8; round++) {
      const issued = await Promise.all([
        staffSvc.issueEnrollment(clinicId, ids.admin, person),
        staffSvc.issueEnrollment(clinicId, ids.admin, person),
        staffSvc.issueEnrollment(clinicId, ids.admin, person),
      ]);
      const redeemed = await Promise.allSettled(issued.map((i) => staffSvc.enroll(i.code)));
      // Only the last code issued can win; the others were cancelled.
      expect(redeemed.filter((r) => r.status === 'fulfilled').length).toBeLessThanOrEqual(1);
      expect(await live()).toBe(1);
    }
  });

  it('keeps one live session even if several valid codes exist at once', async () => {
    const person = await addStaff('admission', 'Dos Codigos Prueba');
    const codes = [newSecretToken(), newSecretToken(), newSecretToken(), newSecretToken()];
    for (const c of codes) {
      await db.query(
        `INSERT INTO staff_enrollment (staff_id, issued_by, code_hash, expires_at) VALUES ($1, $2, $3, $4)`,
        [person, ids.admin, hashToken(c), new Date(clock.getTime() + 600_000)],
      );
    }
    const results = await Promise.allSettled(codes.map((c) => staffSvc.enroll(c)));
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    const sessions = await db.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM staff_session WHERE staff_id = $1 AND revoked_at IS NULL',
      [person],
    );
    expect(sessions.rows[0]!.n).toBe(1);
    // The database itself refuses a second live session for the same person.
    await expect(
      db.query(
        `INSERT INTO staff_session (staff_id, token_hash, created_at, last_seen_at, expires_at)
         VALUES ($1, $2, now(), now(), now() + interval '1 hour')`,
        [person, hashToken(newSecretToken())],
      ),
    ).rejects.toThrow(/staff_session_one_active/);
  });

  it('stores only hashes and audits start, end and bad codes without the secrets', async () => {
    const { code } = await staffSvc.issueEnrollment(clinicId, ids.admin, admission);
    const { sessionToken } = await staffSvc.enroll(code);
    await staffSvc.logout(sessionToken);
    await expectDomain(staffSvc.enroll(code), 'forbidden');
    const dump = JSON.stringify([
      (await db.query('SELECT * FROM staff_enrollment')).rows,
      (await db.query('SELECT * FROM staff_session')).rows,
      (await db.query('SELECT * FROM audit_event')).rows,
    ]);
    expect(dump).not.toContain(code);
    expect(dump).not.toContain(sessionToken);
    const types = await db.query<{ event_type: string }>(
      `SELECT DISTINCT event_type FROM audit_event WHERE event_type LIKE 'staff.%'`,
    );
    // The database is shared by test files that run in parallel, so other staff events
    // (sign-in tests) may be present: check these four exist rather than that only they do.
    expect(types.rows.map((r) => r.event_type)).toEqual(
      expect.arrayContaining([
        'staff.enrollment_issued',
        'staff.session_ended',
        'staff.session_rejected',
        'staff.session_started',
      ]),
    );
  });
});

describe('staff routes: Admission creates the case and approves the phone (D-030)', () => {
  const newCase = {
    firstName: 'Lucía',
    lastInitial: 'M',
    authorization: { grantedBy: 'Paciente Lucía', textVersion: 'v0.1' },
    contacts: [{ phone: '+34600000401', role: 'primary', language: 'es' }],
  };

  it('enrols with a one-use code and sets a staff-only cookie', async () => {
    const { code } = await staffSvc.issueEnrollment(clinicId, ids.admin, admission);
    const res = await post('/api/staff/enroll', { code });
    expect(res.statusCode).toBe(200);
    const header = String(res.headers['set-cookie']);
    expect(header).toMatch(
      /^wb_staff=[A-Za-z0-9_-]{43}; Path=\/api\/staff; HttpOnly; Secure; SameSite=Strict$/,
    );
    expect((await post('/api/staff/enroll', { code })).statusCode).toBe(403);
    expect((await post('/api/staff/enroll', {})).statusCode).toBe(403);
  });

  it('provisions through HTTP: only an administrator, for their own clinic, shown once', async () => {
    const adminToken = await sessionFor(ids.admin);
    const ok = await post('/api/staff/enrollments', { staffId: ids.nurse }, adminToken);
    expect(ok.statusCode).toBe(201);
    const { code } = ok.json<{ code: string }>();
    expect((await post('/api/staff/enroll', { code })).statusCode).toBe(200);

    expect((await post('/api/staff/enrollments', { staffId: ids.nurse })).statusCode).toBe(401);
    const adm = await sessionFor(admission);
    expect((await post('/api/staff/enrollments', { staffId: ids.nurse }, adm)).statusCode).toBe(
      403,
    );
    const admin2 = await sessionFor(ids.admin);
    expect(
      (await post('/api/staff/enrollments', { staffId: other.staffId }, admin2)).statusCode,
    ).toBe(404);
    expect((await post('/api/staff/enrollments', { staffId: 7 }, admin2)).statusCode).toBe(400);
  });

  it('needs a session, and only Admission or an administrator may create a case', async () => {
    expect((await post('/api/staff/cases', newCase)).statusCode).toBe(401);
    expect((await post('/api/staff/cases', newCase, 'x'.repeat(43))).statusCode).toBe(401);
    expect((await post('/api/staff/cases', newCase, await sessionFor(ids.nurse))).statusCode).toBe(
      403,
    );
    expect((await post('/api/staff/cases', newCase, await sessionFor(ids.desk))).statusCode).toBe(
      403,
    );
    expect((await post('/api/staff/cases', newCase, await sessionFor(ids.admin))).statusCode).toBe(
      201,
    );
  });

  it('takes clinic and person from the session, never from the body', async () => {
    const token = await sessionFor(admission);
    const res = await post(
      '/api/staff/cases',
      { ...newCase, clinicId: other.clinicId, staffId: other.staffId },
      token,
    );
    expect(res.statusCode).toBe(201);
    const { caseId } = res.json<{ caseId: string }>();
    const row = await db.query<{ clinic_id: string; created_by: string }>(
      'SELECT clinic_id, created_by FROM patient_case WHERE id = $1',
      [caseId],
    );
    expect(row.rows[0]).toEqual({ clinic_id: clinicId, created_by: admission });
    const bad = await post('/api/staff/cases', { ...newCase, firstName: '123' }, token);
    expect(bad.statusCode).toBe(400);
  });

  it('runs the whole flow: create, QR, phone asks, tablet approves, phone gets its session', async () => {
    const token = await sessionFor(admission);
    const created = await post('/api/staff/cases', newCase, token);
    const { contacts } = created.json<{ contacts: { contactId: string; role: string }[] }>();
    const contactId = contacts[0]!.contactId;

    const qr = await post(`/api/staff/contacts/${contactId}/claim-qr`, {}, token);
    expect(qr.statusCode).toBe(200);
    const { token: claimToken, tokenId } = qr.json<{ token: string; tokenId: string }>();

    const b64 = (n: number) => Buffer.alloc(32, n).toString('base64url');
    const phone = await post('/api/claim/request', {
      token: claimToken,
      devicePublicKey: { kty: 'EC', crv: 'P-256', x: b64(1), y: b64(101) },
      privacyAccepted: true,
      language: 'es',
    });
    const { requestSecret, shortCode } = phone.json<{ requestSecret: string; shortCode: string }>();

    const wrong = await post(
      '/api/staff/claims/approve',
      { claimTokenId: tokenId, shortCode: 'ZZZZ' },
      token,
    );
    expect(wrong.statusCode).toBe(400);
    const noToken = await post('/api/staff/claims/approve', { claimTokenId: tokenId, shortCode });
    expect(noToken.statusCode).toBe(401);
    const malformed = await post(
      '/api/staff/claims/approve',
      { claimTokenId: 7, shortCode },
      token,
    );
    expect(malformed.statusCode).toBe(400);
    const ok = await post('/api/staff/claims/approve', { claimTokenId: tokenId, shortCode }, token);
    expect(ok.statusCode).toBe(200);

    const done = await post('/api/claim/poll', { requestSecret });
    expect(done.statusCode).toBe(200);
    expect(String(done.headers['set-cookie'])).toContain('wb_session=');
  });

  it('a nurse cannot issue QR codes, a staff of another clinic cannot touch the contact', async () => {
    const adm = await sessionFor(admission);
    const created = await post('/api/staff/cases', newCase, adm);
    const contactId = created.json<{ contacts: { contactId: string }[] }>().contacts[0]!.contactId;
    const nurse = await sessionFor(ids.nurse);
    expect((await post(`/api/staff/contacts/${contactId}/claim-qr`, {}, nurse)).statusCode).toBe(
      403,
    );

    const foreignAdmin = await addStaff('clinic_admin', 'Admin Ajeno', other.clinicId);
    const { code } = await staffSvc.issueEnrollment(other.clinicId, foreignAdmin, other.staffId);
    const foreign = (await staffSvc.enroll(code)).sessionToken;
    expect((await post(`/api/staff/contacts/${contactId}/claim-qr`, {}, foreign)).statusCode).toBe(
      404,
    );
  });

  it('logout clears the cookie and ends the session; there are no GET routes', async () => {
    const token = await sessionFor(admission);
    const out = await post('/api/staff/logout', {}, token);
    expect(out.statusCode).toBe(200);
    expect(String(out.headers['set-cookie'])).toContain('Max-Age=0');
    expect((await post('/api/staff/cases', newCase, token)).statusCode).toBe(401);
    for (const url of ['/api/staff/cases', '/api/staff/enroll', '/api/staff/claims/approve']) {
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
    }
  });

  it('refuses form posts, so a foreign page cannot submit on behalf of staff', async () => {
    const token = await sessionFor(admission);
    const res = await app.inject({
      method: 'POST',
      url: '/api/staff/cases',
      headers: {
        cookie: `${STAFF_COOKIE}=${token}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      payload: 'firstName=X',
    });
    expect(res.statusCode).toBe(415);
  });

  it('a companion session is not a staff session, and vice versa', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/staff/cases',
      headers: { cookie: 'wb_session=' + 'a'.repeat(43) },
      payload: newCase as object,
    });
    expect(res.statusCode).toBe(401);
  });
});
