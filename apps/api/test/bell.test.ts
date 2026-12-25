import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { BellService, BELL_POLICY } from '../src/bell/bell-service.js';
import { PurgeService } from '../src/purge/purge-service.js';
import { CaseService } from '../src/cases/case-service.js';
import { CompanionService, type CompanionContext } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { DomainError } from '../src/domain-errors.js';
import { buildApp, SESSION_COOKIE, STAFF_COOKIE } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { StaffSessionService } from '../src/staff/staff-session-service.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

// Invented data only. Bell parameters are PROVISIONAL (D-006).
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
const companion = new CompanionService(db, keys, now, NO_PROOF);
const bell = new BellService(db, audit, now);
const app = await buildApp({
  db,
  companion,
  cases,
  bell,
  staff: new StaffSessionService({ db, audit, now }),
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
});

let clinicId: string;
let nurse: string;
let desk: string;
let statusId: string;
let other: { clinicId: string; staffId: string };

const one = async (sql: string, params: unknown[]): Promise<string> =>
  (await db.query<{ id: string }>(`${sql} RETURNING id`, params)).rows[0]!.id;

beforeAll(async () => {
  ({ clinicId } = await seedClinic(db));
  other = await seedClinic(db);
  await db.query('UPDATE clinic SET bell_enabled = true WHERE id = $1', [clinicId]);
  nurse = await one(
    `INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1,'nurse','Enfermera Prueba')`,
    [clinicId],
  );
  desk = await one(
    `INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1,'desk','Mostrador Prueba')`,
    [clinicId],
  );
  statusId = await one(
    `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order)
     VALUES ($1,'in_or','info','En quirófano','In the operating room',1)`,
    [clinicId],
  );
});

afterAll(async () => {
  await app.close();
  await db.end();
});

async function makeCase(roles: ('primary' | 'secondary')[] = ['primary'], clinic = clinicId) {
  const staff = clinic === clinicId ? nurse : other.staffId;
  const created = await cases.createCase({
    clinicId: clinic,
    staffId: staff,
    firstName: 'Lucía',
    lastInitial: 'G',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    contacts: roles.map((role, i) => ({
      phone: `+3460000022${String(i)}`,
      role,
      language: 'es' as const,
    })),
  });
  const tokens: string[] = [];
  for (const c of created.contacts) {
    await db.query('UPDATE contact SET companion_consent_at = now() WHERE id = $1', [c.contactId]);
    const access = await one('INSERT INTO companion_access (contact_id) VALUES ($1)', [
      c.contactId,
    ]);
    const t = newSecretToken();
    await db.query(`INSERT INTO device (access_id, public_key, session_hash) VALUES ($1,'k',$2)`, [
      access,
      hashToken(t),
    ]);
    tokens.push(t);
  }
  const ctxs: CompanionContext[] = [];
  for (const t of tokens) ctxs.push((await companion.resolveSession(t))!);
  return { caseId: created.caseId, ctxs, tokens };
}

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

const send = (caseId: string, staff = nurse) =>
  cases.sendStatus({ clinicId, staffId: staff, caseId, catalogStatusId: statusId });

describe('Campana (F-08, D-005, D-006)', () => {
  it('is available from the start; ringing makes it pending and visible with the time', async () => {
    const c = await makeCase();
    expect((await bell.stateFor(c.ctxs[0]!)).state).toBe('available');
    const s = await bell.ring(c.ctxs[0]!);
    expect(s.state).toBe('pending');
    expect(s.requestedAt).toBe(clock.toISOString());
  });

  it('allows one request per hour and only the primary contact', async () => {
    const c = await makeCase(['primary', 'secondary']);
    await expect(bell.ring(c.ctxs[1]!)).rejects.toSatisfy(
      (e) => e instanceof DomainError && e.code === 'forbidden',
    );
    await bell.ring(c.ctxs[0]!);
    await expect(bell.ring(c.ctxs[0]!)).rejects.toSatisfy(
      (e) => e instanceof DomainError && e.code === 'conflict',
    );
    // Still pending after the hour: a second request is refused, never doubled.
    minutes(BELL_POLICY.cooldownMinutes + 1);
    await expect(bell.ring(c.ctxs[0]!)).rejects.toSatisfy(
      (e) => e instanceof DomainError && e.code === 'conflict',
    );
  });

  it('returns after an hour once answered', async () => {
    const c = await makeCase();
    await bell.ring(c.ctxs[0]!);
    const [p] = (await bell.pending(clinicId)).filter((x) => x.caseId === c.caseId);
    const { eventId } = await send(c.caseId);
    await bell.answer(clinicId, nurse, p!.bellId, eventId);
    expect((await bell.stateFor(c.ctxs[0]!)).state).toBe('answered');
    minutes(BELL_POLICY.cooldownMinutes);
    expect((await bell.stateFor(c.ctxs[0]!)).state).toBe('available');
    expect((await bell.ring(c.ctxs[0]!)).state).toBe('pending');
  });

  it('does nothing when the clinic has not enabled it', async () => {
    const off = await makeCase(['primary'], other.clinicId);
    expect((await bell.stateFor(off.ctxs[0]!)).state).toBe('off');
    await expect(bell.ring(off.ctxs[0]!)).rejects.toSatisfy(
      (e) => e instanceof DomainError && e.code === 'forbidden',
    );
  });

  it('escalates to the front desk after 10 minutes, still pending', async () => {
    const c = await makeCase();
    await bell.ring(c.ctxs[0]!);
    const find = async () => (await bell.pending(clinicId)).find((x) => x.caseId === c.caseId)!;
    minutes(9);
    expect((await find()).escalated).toBe(false);
    minutes(1);
    const p = await find();
    expect(p.escalated).toBe(true);
    expect(p.minutesPending).toBe(10);
  });

  it('is closed only by a catalogue status of the same case, sent after the request', async () => {
    const a = await makeCase();
    const b = await makeCase();
    const early = await send(a.caseId);
    minutes(1);
    await bell.ring(a.ctxs[0]!);
    const p = (await bell.pending(clinicId)).find((x) => x.caseId === a.caseId)!;
    const bad = (eventId: string, staff = nurse) =>
      expect(bell.answer(clinicId, staff, p.bellId, eventId)).rejects.toSatisfy(
        (e) => e instanceof DomainError && e.code === 'invalid_input',
      );
    await bad(early.eventId); // predates the request
    await bad((await send(b.caseId)).eventId); // another case
    await bad('00000000-0000-4000-8000-000000000000'); // not an event
    minutes(1);
    const undone = await send(a.caseId);
    await db.query('UPDATE status_event SET undone_at = now() WHERE id = $1', [undone.eventId]);
    await bad(undone.eventId); // undone
    expect((await bell.stateFor(a.ctxs[0]!)).state).toBe('pending');
    await bell.answer(clinicId, nurse, p.bellId, (await send(a.caseId)).eventId);
    expect((await bell.stateFor(a.ctxs[0]!)).state).toBe('answered');
    // Another clinic cannot answer it.
    await expect(
      bell.answer(other.clinicId, other.staffId, p.bellId, early.eventId),
    ).rejects.toSatisfy((e) => e instanceof DomainError && e.code === 'not_found');
  });

  it('http: GET never rings, POST rings; desk sees the list but cannot answer', async () => {
    const c = await makeCase();
    const cookie = `${SESSION_COOKIE}=${c.tokens[0]!}`;
    const get = await app.inject({
      method: 'GET',
      url: '/api/companion/bell',
      headers: { cookie },
    });
    expect(get.statusCode).toBe(404);
    const rung = await app.inject({
      method: 'POST',
      url: '/api/companion/bell',
      headers: { cookie },
    });
    expect(rung.statusCode).toBe(201);
    expect(rung.json<{ state: string }>().state).toBe('pending');
    const tl = await app.inject({
      method: 'GET',
      url: '/api/companion/timeline',
      headers: { cookie },
    });
    expect(tl.json<{ bell: { state: string } }>().bell.state).toBe('pending');

    const deskCookie = await staffCookie(desk);
    const list = await app.inject({
      method: 'GET',
      url: '/api/staff/bell',
      headers: { cookie: deskCookie },
    });
    const pending = list.json<{ pending: { bellId: string; caseId: string }[] }>().pending;
    const mine = pending.find((x) => x.caseId === c.caseId)!;
    const { eventId } = await send(c.caseId, desk);
    const denied = await app.inject({
      method: 'POST',
      url: `/api/staff/bell/${mine.bellId}/answer`,
      headers: { cookie: deskCookie },
      payload: { statusEventId: eventId },
    });
    expect(denied.statusCode).toBe(403);
    expect((await bell.pending(clinicId)).some((x) => x.caseId === c.caseId)).toBe(true);

    const nurseCookie = await staffCookie(nurse);
    const nurseEvent = await send(c.caseId);
    const ok = await app.inject({
      method: 'POST',
      url: `/api/staff/bell/${mine.bellId}/answer`,
      headers: { cookie: nurseCookie },
      payload: { statusEventId: nurseEvent.eventId },
    });
    expect(ok.statusCode).toBe(200);
  });

  it('keeps a pending request visible and blocks the discharge until a nurse answers it', async () => {
    const c = await makeCase();
    await bell.ring(c.ctxs[0]!);
    const purge = new PurgeService(db, keys, audit, now);
    await expect(purge.discharge(clinicId, nurse, c.caseId)).rejects.toSatisfy(
      (e) => e instanceof DomainError && e.code === 'conflict',
    );
    // Even if the case were closed by another path, the list does not hide it.
    await db.query(
      `UPDATE patient_case SET state='discharged', discharged_at=$2, access_expires_at=$3 WHERE id=$1`,
      [c.caseId, clock, new Date(clock.getTime() + 4 * 3_600_000)],
    );
    expect((await bell.pending(clinicId)).some((x) => x.caseId === c.caseId)).toBe(true);
    expect((await bell.stateFor(c.ctxs[0]!)).state).toBe('pending');
  });

  it('reopens the request when the status that answered it is undone', async () => {
    const c = await makeCase();
    await bell.ring(c.ctxs[0]!);
    minutes(1);
    const p = (await bell.pending(clinicId)).find((x) => x.caseId === c.caseId)!;
    const { eventId } = await send(c.caseId);
    await bell.answer(clinicId, nurse, p.bellId, eventId);
    expect((await bell.stateFor(c.ctxs[0]!)).state).toBe('answered');
    await cases.undoStatus(clinicId, nurse, eventId);
    expect((await bell.stateFor(c.ctxs[0]!)).state).toBe('pending');
    expect((await bell.pending(clinicId)).some((x) => x.caseId === c.caseId)).toBe(true);
    // A new, real answer closes it again.
    await bell.answer(clinicId, nurse, p.bellId, (await send(c.caseId)).eventId);
    expect((await bell.stateFor(c.ctxs[0]!)).state).toBe('answered');
  });

  it('serialises ringing and discharging: a case is never closed with a request pending', async () => {
    const c = await makeCase();
    const purge = new PurgeService(db, keys, audit, now);
    // A request is being registered (case row locked, bell inserted, not yet committed)
    // when the discharge starts. The discharge must wait, then see it and refuse.
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT 1 FROM patient_case WHERE id = $1 FOR UPDATE', [c.caseId]);
      await client.query(
        'INSERT INTO bell_request (case_id, contact_id, requested_at) VALUES ($1, $2, $3)',
        [c.caseId, c.ctxs[0]!.contactId, clock],
      );
      const discharge = purge.discharge(clinicId, nurse, c.caseId).then(
        () => 'discharged',
        (e: unknown) => (e instanceof DomainError ? e.code : 'other'),
      );
      await new Promise((r) => setTimeout(r, 150));
      await client.query('COMMIT');
      expect(await discharge).toBe('conflict');
    } finally {
      client.release();
    }
    const r = await db.query<{ state: string }>('SELECT state FROM patient_case WHERE id = $1', [
      c.caseId,
    ]);
    expect(r.rows[0]!.state).toBe('open');
  });

  it('refuses to ring once the case is discharged', async () => {
    const c = await makeCase();
    const purge = new PurgeService(db, keys, audit, now);
    await purge.discharge(clinicId, nurse, c.caseId);
    await expect(bell.ring(c.ctxs[0]!)).rejects.toSatisfy(
      (e) => e instanceof DomainError && e.code === 'conflict',
    );
  });

  it('never leaves a closed case with a pending request under concurrent ring and discharge', async () => {
    for (let i = 0; i < 15; i++) {
      const c = await makeCase();
      const purge = new PurgeService(db, keys, audit, now);
      await Promise.allSettled([bell.ring(c.ctxs[0]!), purge.discharge(clinicId, nurse, c.caseId)]);
      const r = await db.query(
        `SELECT 1 FROM patient_case p JOIN bell_request b ON b.case_id = p.id
          WHERE p.id = $1 AND p.state = 'discharged' AND b.answered_at IS NULL`,
        [c.caseId],
      );
      expect(r.rowCount).toBe(0);
    }
  });
});
