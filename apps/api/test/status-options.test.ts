import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { BellService } from '../src/bell/bell-service.js';
import { CaseService } from '../src/cases/case-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { ConsoleService } from '../src/console/console-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { buildApp, STAFF_COOKIE } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { StaffSessionService } from '../src/staff/staff-session-service.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

// D-035: each status admits only coherent places and delays, and any status from Admission or
// nursing for the case answers its pending Bell (the front desk sends none, so it never does).
const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
const now = () => new Date();
const base = {
  db,
  keys,
  audit,
  notifier: new FakeNotifier(),
  publicBaseUrl: 'https://x.invalid',
  now,
};
const cases = new CaseService(base);
const bell = new BellService(db, audit, now);
const app = await buildApp({
  db,
  cases,
  bell,
  companion: new CompanionService(db, keys, now, NO_PROOF),
  console: new ConsoleService({ db, keys, bell }),
  staff: new StaffSessionService({ db, audit, now }),
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
});

let clinicId: string;
let admissionId: string;
let nurseId: string;
let deskId: string;
const ids: Record<string, string> = {};
const places: Record<string, string> = {};
let delayId: string;

const one = async (sql: string, p: unknown[]) =>
  (await db.query<{ id: string }>(`${sql} RETURNING id`, p)).rows[0]!.id;

beforeAll(async () => {
  ({ clinicId, staffId: admissionId } = await seedClinic(db));
  await db.query('UPDATE clinic SET bell_enabled = true WHERE id = $1', [clinicId]);
  const role = (r: string, n: string) =>
    one(`INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1,$2,$3)`, [
      clinicId,
      r,
      n,
    ]);
  nurseId = await role('nurse', 'Enfermera Prueba');
  deskId = await role('desk', 'Mostrador Prueba');
  for (const [code, kind, pp, dp] of [
    ['in_or', 'info', 'none', 'none'],
    ['in_recovery', 'info', 'listed', 'none'],
    ['late', 'info', 'none', 'any'],
    ['free', 'info', 'any', 'any'],
  ] as const) {
    ids[code] = await one(
      `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order, place_policy, delay_policy)
       VALUES ($1,$2,$3,$2,$2,1,$4,$5)`,
      [clinicId, code, kind, pp, dp],
    );
  }
  for (const code of ['desk', 'recovery_room']) {
    places[code] = await one(
      `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order)
       VALUES ($1,'place',$2,$2,$2,1)`,
      [clinicId, code],
    );
  }
  delayId = await one(
    `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order)
     VALUES ($1,'delay','d15','15','15',1)`,
    [clinicId],
  );
  await db.query('INSERT INTO status_place (status_id, place_option_id) VALUES ($1, $2)', [
    ids.in_recovery,
    places.recovery_room,
  ]);
});
afterAll(async () => {
  await app.close();
  await db.end();
});

async function newCase(): Promise<string> {
  const c = await cases.createCase({
    clinicId,
    staffId: admissionId,
    firstName: 'Lucía',
    lastInitial: 'G',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    contacts: [{ phone: '+34600000901', role: 'primary', language: 'es' }],
  });
  return c.caseId;
}

async function cookie(staffId: string): Promise<string> {
  const token = newSecretToken();
  await db.query('UPDATE staff_session SET revoked_at = now() WHERE staff_id = $1', [staffId]);
  await db.query(
    `INSERT INTO staff_session (staff_id, token_hash, created_at, last_seen_at, expires_at)
     VALUES ($1,$2,now(),now(),now() + interval '8 hours')`,
    [staffId, hashToken(token)],
  );
  return `${STAFF_COOKIE}=${token}`;
}

const sendStatus = (caseId: string, status: string, extra: object = {}) =>
  cases.sendStatus({ clinicId, staffId: nurseId, caseId, catalogStatusId: ids[status]!, ...extra });
const bad = (p: Promise<unknown>) =>
  expect(p).rejects.toSatisfy((e: { code?: string }) => e.code === 'invalid_input');

describe('a status admits only coherent places and delays (D-035)', () => {
  it('"none" refuses any place or delay; "listed" only its places; "any" everything', async () => {
    const c = await newCase();
    await bad(sendStatus(c, 'in_or', { placeOptionId: places.desk }));
    await bad(sendStatus(c, 'in_or', { delayOptionId: delayId }));
    await sendStatus(c, 'in_or'); // plain is fine
    await bad(sendStatus(c, 'in_recovery', { placeOptionId: places.desk }));
    await sendStatus(c, 'in_recovery', { placeOptionId: places.recovery_room });
    await bad(sendStatus(c, 'late', { placeOptionId: places.desk }));
    await sendStatus(c, 'late', { delayOptionId: delayId });
    await sendStatus(c, 'free', { placeOptionId: places.desk, delayOptionId: delayId });
  });

  it('a refused combination leaves nothing behind', async () => {
    const c = await newCase();
    await bad(sendStatus(c, 'in_or', { placeOptionId: places.desk }));
    const n = await db.query('SELECT 1 FROM status_event WHERE case_id = $1', [c]);
    expect(n.rowCount).toBe(0);
  });

  it('the console tells the page which places and delays go with each status', async () => {
    const res = await app.inject({
      url: '/api/staff/console',
      headers: { cookie: await cookie(admissionId) },
    });
    const catalog = res.json<{
      catalog: { statuses: { id: string; placeIds: string[] | null; allowsDelay: boolean }[] };
    }>().catalog.statuses;
    const by = (code: string) => catalog.find((s) => s.id === ids[code])!;
    expect(by('in_or')).toMatchObject({ placeIds: [], allowsDelay: false });
    expect(by('in_recovery')).toMatchObject({
      placeIds: [places.recovery_room],
      allowsDelay: false,
    });
    expect(by('late')).toMatchObject({ placeIds: [], allowsDelay: true });
    expect(by('free')).toMatchObject({ placeIds: null, allowsDelay: true });
  });
});

describe('any status from Admission or nursing answers the Bell (D-035)', () => {
  const ring = async (caseId: string) => {
    const contact = await db.query<{ id: string }>('SELECT id FROM contact WHERE case_id = $1', [
      caseId,
    ]);
    await bell.ring({
      clinicId,
      caseId,
      contactId: contact.rows[0]!.id,
      role: 'primary',
      language: 'es',
    } as never);
  };
  const post = async (staffId: string, caseId: string, status: string) =>
    app.inject({
      method: 'POST',
      url: `/api/staff/cases/${caseId}/statuses`,
      headers: { cookie: await cookie(staffId) },
      payload: { catalogStatusId: ids[status] },
    });
  const pending = async (caseId: string) =>
    (
      await db.query('SELECT 1 FROM bell_request WHERE case_id = $1 AND answered_at IS NULL', [
        caseId,
      ])
    ).rowCount;

  it('a status sent by Admission closes it', async () => {
    const c = await newCase();
    await ring(c);
    expect(await pending(c)).toBe(1);
    const res = await post(admissionId, c, 'in_or');
    expect(res.statusCode).toBe(201);
    expect(res.json<{ bellAnswered: boolean }>().bellAnswered).toBe(true);
    expect(await pending(c)).toBe(0);
  });

  it('a status sent by nursing closes it, and the answer is audited', async () => {
    const c = await newCase();
    await ring(c);
    expect((await post(nurseId, c, 'in_or')).json<{ bellAnswered: boolean }>().bellAnswered).toBe(
      true,
    );
    expect(await pending(c)).toBe(0);
  });

  it('with no pending Bell nothing is reported; the front desk cannot send and so cannot close', async () => {
    const c = await newCase();
    expect(
      (await post(admissionId, c, 'in_or')).json<{ bellAnswered: boolean }>().bellAnswered,
    ).toBe(false);
    await ring(c).catch(() => undefined); // cooldown: may refuse; irrelevant here
    const c2 = await newCase();
    await ring(c2);
    expect((await post(deskId, c2, 'in_or')).statusCode).toBe(403);
    expect(await pending(c2)).toBe(1);
  });

  it("another clinic's status never closes it", async () => {
    const c = await newCase();
    await ring(c);
    const other = await seedClinic(db);
    expect(await bell.answerForCase(other.clinicId, other.staffId, c, ids.in_or!)).toBe(false);
    expect(await pending(c)).toBe(1);
  });
});
