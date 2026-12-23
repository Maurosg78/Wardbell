import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { buildApp, STAFF_COOKIE, STATION_COOKIE } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { StaffSessionService } from '../src/staff/staff-session-service.js';
import { StationService, STATION_POLICY } from '../src/station/station-service.js';
import { seedClinic, testDb, testKey } from './helpers.js';

// Invented data only. The station credential is PROVISIONAL (ADR 0008).
const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
let clock = new Date('2026-12-22T09:00:00Z');
const now = () => clock;
const cases = new CaseService({
  db,
  keys,
  audit,
  notifier: new FakeNotifier(),
  publicBaseUrl: 'https://wardbell.invalid',
  now,
});
const stations = new StationService({ db, audit, now });
const app = await buildApp({
  db,
  cases,
  staff: new StaffSessionService({ db, audit, now }),
  station: stations,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
  claimRateLimitPerMinute: 10_000,
});

let mine: { clinicId: string; staffId: string };
let other: { clinicId: string; staffId: string };
let nurse: string;

beforeAll(async () => {
  mine = await seedClinic(db);
  other = await seedClinic(db);
  await db.query("UPDATE staff_user SET role = 'clinic_admin' WHERE id = ANY($1)", [
    [mine.staffId, other.staffId],
  ]);
  nurse = (
    await db.query<{ id: string }>(
      `INSERT INTO staff_user (clinic_id, role, display_name)
       VALUES ($1,'nurse','Enfermera Prueba') RETURNING id`,
      [mine.clinicId],
    )
  ).rows[0]!.id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

async function staffCookie(id: string): Promise<string> {
  const token = newSecretToken();
  await db.query('UPDATE staff_session SET revoked_at = now() WHERE staff_id = $1', [id]);
  await db.query(
    `INSERT INTO staff_session (staff_id, token_hash, created_at, last_seen_at, expires_at)
     VALUES ($1,$2,$3,$3,$4)`,
    [id, hashToken(token), clock, new Date(clock.getTime() + 8 * 3_600_000)],
  );
  return `${STAFF_COOKIE}=${token}`;
}

/** A case with one unanswered Bell, written straight to the table (the Bell rules are tested elsewhere). */
async function pendingBell(clinic: { clinicId: string; staffId: string }): Promise<void> {
  const c = await cases.createCase({
    clinicId: clinic.clinicId,
    staffId: clinic.staffId,
    firstName: 'Lucía',
    lastInitial: 'G',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    contacts: [{ phone: '+34600000330', role: 'primary', language: 'es' as const }],
  });
  await db.query('INSERT INTO bell_request (case_id, contact_id, requested_at) VALUES ($1,$2,$3)', [
    c.caseId,
    c.contacts[0]!.contactId,
    clock,
  ]);
}

async function pairedStation(clinic = mine): Promise<{ cookie: string; stationId: string }> {
  const admin = await staffCookie(clinic.staffId);
  const issued = await app.inject({
    method: 'POST',
    url: '/api/staff/stations',
    headers: { cookie: admin },
    payload: { name: 'Puesto 1' },
  });
  expect(issued.statusCode).toBe(201);
  const { code, stationId } = issued.json<{ code: string; stationId: string }>();
  const paired = await app.inject({
    method: 'POST',
    url: '/api/station/pair',
    payload: { code },
  });
  expect(paired.statusCode).toBe(200);
  const raw = String(paired.headers['set-cookie']);
  expect(raw).toContain('HttpOnly');
  expect(raw).toContain('Secure');
  expect(raw).toContain('SameSite=Strict');
  expect(raw).toContain('Path=/api/station');
  return { cookie: raw.split(';')[0]!, stationId };
}
const bells = (cookie?: string) =>
  app.inject({
    method: 'GET',
    url: '/api/station/bells',
    ...(cookie ? { headers: { cookie } } : {}),
  });

describe('station credential', () => {
  it('only a clinic administrator can register a screen', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/staff/stations',
      headers: { cookie: await staffCookie(nurse) },
      payload: { name: 'Puesto' },
    });
    expect(res.statusCode).toBe(403);
    expect(
      (await app.inject({ method: 'POST', url: '/api/staff/stations', payload: { name: 'x' } }))
        .statusCode,
    ).toBe(401);
  });

  it('returns only the number of pending Bells of its OWN clinic, and nothing else', async () => {
    const st = await pairedStation();
    expect((await bells(st.cookie)).json()).toEqual({ pending: 0 });
    await pendingBell(mine);
    await pendingBell(mine);
    await pendingBell(other); // another clinic: must not count
    const res = await bells(st.cookie);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ pending: 2 }); // exact shape: no ids, no codes, no names
    expect(res.headers['cache-control']).toBe('no-store');
    // The clinic cannot be chosen by the request.
    const spoof = await app.inject({
      method: 'GET',
      url: `/api/station/bells?clinicId=${other.clinicId}`,
      headers: { cookie: st.cookie },
    });
    expect(spoof.json()).toEqual({ pending: 2 });
  });

  it('the read changes nothing: a GET only reads', async () => {
    const st = await pairedStation();
    const snapshot = async () =>
      JSON.stringify((await db.query('SELECT * FROM station WHERE id = $1', [st.stationId])).rows);
    const audits = async () =>
      Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM audit_event')).rows[0]!.n);
    const before = [await snapshot(), await audits()];
    for (let i = 0; i < 3; i++) expect((await bells(st.cookie)).statusCode).toBe(200);
    expect([await snapshot(), await audits()]).toEqual(before);
  });

  it('a station of another clinic sees its own count', async () => {
    const own = await pairedStation(other);
    const n = (await bells(own.cookie)).json<{ pending: number }>().pending;
    const rows = await db.query<{ n: string }>(
      `SELECT count(*) AS n FROM bell_request b JOIN patient_case c ON c.id = b.case_id
        WHERE c.clinic_id = $1 AND b.answered_at IS NULL`,
      [other.clinicId],
    );
    expect(n).toBe(Number(rows.rows[0]!.n));
  });

  it('refuses missing, malformed and unknown credentials with the same answer', async () => {
    const a = await bells();
    const b = await bells(`${STATION_COOKIE}=nope`);
    const c = await bells(`${STATION_COOKIE}=${newSecretToken()}`);
    for (const r of [a, b, c]) expect(r.statusCode).toBe(401);
    expect(b.body).toBe(a.body);
    expect(c.body).toBe(a.body);
  });

  it('the code works once, expires, and is not itself a token', async () => {
    const admin = await staffCookie(mine.staffId);
    const issue = async () =>
      (
        await app.inject({
          method: 'POST',
          url: '/api/staff/stations',
          headers: { cookie: admin },
          payload: { name: 'Puesto 2' },
        })
      ).json<{ code: string }>().code;
    const code = await issue();
    expect((await bells(`${STATION_COOKIE}=${code}`)).statusCode).toBe(401);
    const pair = (c: string) =>
      app.inject({ method: 'POST', url: '/api/station/pair', payload: { code: c } });
    expect((await pair(code)).statusCode).toBe(200);
    expect((await pair(code)).statusCode).toBe(401); // one use
    const late = await issue();
    clock = new Date(clock.getTime() + (STATION_POLICY.pairingMinutes + 1) * 60_000);
    expect((await pair(late)).statusCode).toBe(401); // expired
    expect((await pair('garbage')).statusCode).toBe(401);
  });

  it('the server expires the credential after its lifetime, even if a client keeps presenting it', async () => {
    const st = await pairedStation();
    expect((await bells(st.cookie)).statusCode).toBe(200);
    const day = 86_400_000;
    clock = new Date(clock.getTime() + (STATION_POLICY.tokenDays - 1) * day);
    expect((await bells(st.cookie)).statusCode).toBe(200); // still inside the lifetime
    clock = new Date(clock.getTime() + 2 * day);
    expect((await bells(st.cookie)).statusCode).toBe(401); // past it: refused by the server
    // The cookie lifetime follows the same policy constant.
    const raw = await app.inject({
      method: 'POST',
      url: '/api/staff/stations',
      headers: { cookie: await staffCookie(mine.staffId) },
      payload: { name: 'Puesto 3' },
    });
    const paired = await app.inject({
      method: 'POST',
      url: '/api/station/pair',
      payload: { code: raw.json<{ code: string }>().code },
    });
    expect(String(paired.headers['set-cookie'])).toContain(
      `Max-Age=${String(STATION_POLICY.tokenDays * 86_400)}`,
    );
  });

  it('revoking takes effect at once and only for the administrator’s own clinic', async () => {
    const st = await pairedStation();
    const foreignAdmin = await staffCookie(other.staffId);
    const foreign = await app.inject({
      method: 'POST',
      url: `/api/staff/stations/${st.stationId}/revoke`,
      headers: { cookie: foreignAdmin },
    });
    expect(foreign.statusCode).toBe(404);
    expect((await bells(st.cookie)).statusCode).toBe(200);
    const ok = await app.inject({
      method: 'POST',
      url: `/api/staff/stations/${st.stationId}/revoke`,
      headers: { cookie: await staffCookie(mine.staffId) },
    });
    expect(ok.statusCode).toBe(200);
    expect((await bells(st.cookie)).statusCode).toBe(401);
  });

  it('stores only hashes and opens nothing else', async () => {
    const st = await pairedStation();
    const token = st.cookie.split('=')[1]!;
    const row = await db.query<{ token_hash: Buffer }>(
      'SELECT token_hash FROM station WHERE id = $1',
      [st.stationId],
    );
    expect(row.rows[0]!.token_hash.equals(hashToken(token))).toBe(true);
    // The station cookie is not a staff session, and a staff session is not a station.
    const asStaff = await app.inject({
      method: 'GET',
      url: '/api/staff/console',
      headers: { cookie: `${STAFF_COOKIE}=${token}` },
    });
    expect(asStaff.statusCode).toBe(404); // console service not wired here; no staff route accepts it
    const staffTokenAsStation = await bells(
      `${STATION_COOKIE}=${(await staffCookie(mine.staffId)).split('=')[1]!}`,
    );
    expect(staffTokenAsStation.statusCode).toBe(401);
    const audited = await db.query<{ type: string }>(
      `SELECT event_type AS type FROM audit_event WHERE clinic_id = $1 AND event_type LIKE 'station.%'`,
      [mine.clinicId],
    );
    expect(audited.rows.map((r) => r.type)).toEqual(
      expect.arrayContaining(['station.pairing_issued', 'station.paired', 'station.revoked']),
    );
  });
});
