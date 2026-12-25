import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { ClaimService } from '../src/claims/claim-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { buildApp, STAFF_COOKIE } from '../src/http/app.js';
import { FakeNotifier, type Notifier } from '../src/notify/notifier.js';
import { ReminderService } from '../src/reminders/reminder-service.js';
import { StaffSessionService } from '../src/staff/staff-session-service.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

// All data below is invented. Place texts and delay phrases are PROVISIONAL clinic config.
const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
const notifier = new FakeNotifier();
let clock = new Date('2026-12-22T09:00:00Z');
const now = () => clock;
const minutes = (n: number) => {
  clock = new Date(clock.getTime() + n * 60_000);
};
const base = { db, keys, audit, notifier, publicBaseUrl: 'https://wardbell.invalid', now };
const cases = new CaseService(base);
const claims = new ClaimService(base);
const staffSvc = new StaffSessionService({ db, audit, now });
const app = await buildApp({
  db,
  companion: new CompanionService(db, keys, now, NO_PROOF),
  claims,
  cases,
  staff: staffSvc,
  reminders: new ReminderService(db, now),
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
  claimRateLimitPerMinute: 10_000,
});

let clinicId: string;
let staffId: string;
let other: { clinicId: string; staffId: string };
const ids: Record<string, string> = {};

const one = async (sql: string, params: unknown[]): Promise<string> =>
  (await db.query<{ id: string }>(`${sql} RETURNING id`, params)).rows[0]!.id;

beforeAll(async () => {
  ({ clinicId, staffId } = await seedClinic(db));
  other = await seedClinic(db);
  ids.st = await one(
    `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order)
     VALUES ($1,'in_or','info','En quirófano','In the operating room',1)`,
    [clinicId],
  );
  ids.place = await one(
    `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order,
        directions_es, directions_en, purpose_es, purpose_en, go_now)
     VALUES ($1,'place','desk','Mostrador','Front desk',1,
        'Planta baja, junto a la entrada','Ground floor, by the entrance',
        'Recoger información del alta','Collect discharge information', true)`,
    [clinicId],
  );
  ids.delay = await one(
    `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order)
     VALUES ($1,'delay','late','La cirugía ha empezado después de lo previsto','Surgery started later than planned',1)`,
    [clinicId],
  );
});

afterAll(async () => {
  await app.close();
  await db.end();
});

const newCase = (clinic = clinicId, staff = staffId) =>
  cases.createCase({
    clinicId: clinic,
    staffId: staff,
    firstName: 'Lucía',
    lastInitial: 'G',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    contacts: [{ phone: '+34600000111', role: 'primary', language: 'es' }],
  });

async function linkDevice(contactId: string): Promise<string> {
  await db.query('UPDATE contact SET companion_consent_at = now() WHERE id = $1', [contactId]);
  const accessId = await one('INSERT INTO companion_access (contact_id) VALUES ($1)', [contactId]);
  const token = newSecretToken();
  await db.query(`INSERT INTO device (access_id, public_key, session_hash) VALUES ($1, 'k', $2)`, [
    accessId,
    hashToken(token),
  ]);
  return token;
}

/** Staff session for a role of a clinic, bypassing enrolment (covered by staff.test). */
async function staffCookie(_clinic: string, id: string): Promise<string> {
  const token = newSecretToken();
  await db.query('UPDATE staff_session SET revoked_at = now() WHERE staff_id = $1', [id]);
  await db.query(
    `INSERT INTO staff_session (staff_id, token_hash, created_at, last_seen_at, expires_at)
     VALUES ($1,$2,$3,$3,$4)`,
    [id, hashToken(token), clock, new Date(clock.getTime() + 8 * 3_600_000)],
  );
  return `${STAFF_COOKIE}=${token}`;
}

describe('hito B #1 and #3: the companion sees when and where', () => {
  it('shows the time of the last notice and, for a place, where, why and go-now', async () => {
    const c = await newCase();
    const token = await linkDevice(c.contacts[0]!.contactId);
    const ctx = await new CompanionService(db, keys, now, NO_PROOF).resolveSession(token);
    const svc = new CompanionService(db, keys, now, NO_PROOF);
    const empty = await svc.timeline(ctx!);
    expect(empty.lastUpdateAt).toBeNull();

    await cases.sendStatus({
      clinicId,
      staffId,
      caseId: c.caseId,
      catalogStatusId: ids.st!,
      placeOptionId: ids.place!,
      delayOptionId: ids.delay!,
    });
    const tl = await svc.timeline(ctx!, 'es');
    expect(tl.lastUpdateAt).toBe(tl.entries[0]!.at);
    expect(tl.entries[0]!.placeInfo).toEqual({
      directions: 'Planta baja, junto a la entrada',
      purpose: 'Recoger información del alta',
      goNow: true,
    });
    expect(tl.entries[0]!.delay).toBe('La cirugía ha empezado después de lo previsto');
    const en = await svc.timeline(ctx!, 'en');
    expect(en.entries[0]!.placeInfo?.directions).toBe('Ground floor, by the entrance');
  });

  it('rejects place details on a delay option', async () => {
    await expect(
      db.query(
        `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order, go_now)
         VALUES ($1,'delay','bad','x','x',9,true)`,
        [clinicId],
      ),
    ).rejects.toThrow();
  });
});

describe('hito B #2: staff reminder when nothing changes', () => {
  it('lists open cases past the threshold, only of the own clinic, staff only', async () => {
    const quiet = await newCase();
    const foreign = await newCase(other.clinicId, other.staffId);
    const reminders = new ReminderService(db, now);
    await db.query('UPDATE patient_case SET created_at = $2 WHERE id = ANY($1::uuid[])', [
      [quiet.caseId, foreign.caseId],
      clock,
    ]);

    minutes(29);
    expect((await reminders.staleCases(clinicId)).some((s) => s.caseId === quiet.caseId)).toBe(
      false,
    );
    minutes(1);
    const stale = await reminders.staleCases(clinicId);
    const mine = stale.find((s) => s.caseId === quiet.caseId);
    expect(mine?.minutesSince).toBe(30);
    expect(stale.some((s) => s.caseId === foreign.caseId)).toBe(false);

    // A new notice resets the clock; an undone one does not count.
    const { eventId } = await cases.sendStatus({
      clinicId,
      staffId,
      caseId: quiet.caseId,
      catalogStatusId: ids.st!,
    });
    expect((await reminders.staleCases(clinicId)).some((s) => s.caseId === quiet.caseId)).toBe(
      false,
    );
    await db.query('UPDATE status_event SET undone_at = now() WHERE id = $1', [eventId]);
    expect((await reminders.staleCases(clinicId)).some((s) => s.caseId === quiet.caseId)).toBe(
      true,
    );
  });

  it('serves it to authenticated staff only and never contacts companions', async () => {
    const before = notifier.sent.length;
    const anon = await app.inject({ method: 'GET', url: '/api/staff/reminders' });
    expect(anon.statusCode).toBe(401);
    const cookie = await staffCookie(clinicId, staffId);
    const res = await app.inject({
      method: 'GET',
      url: '/api/staff/reminders',
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.json<{ stale: unknown[] }>().stale)).toBe(true);
    expect(notifier.sent.length).toBe(before);
  });
});

describe('hito B #5: test message at registration', () => {
  it('reports sent, and failed when the channel cannot deliver', async () => {
    const c = await newCase();
    const cookie = await staffCookie(clinicId, staffId);
    const ok = await app.inject({
      method: 'POST',
      url: `/api/staff/contacts/${c.contacts[0]!.contactId}/invite`,
      headers: { cookie },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ result: 'sent', channel: 'fake' });

    const failing: Notifier = {
      channel: 'fake',
      send: () => Promise.reject(new Error('undeliverable')),
    };
    const result = await new ClaimService({ ...base, notifier: failing }).sendInvite(
      clinicId,
      staffId,
      c.contacts[0]!.contactId,
    );
    expect(result).toBe('failed');
  });

  it('refuses a contact of another clinic', async () => {
    const foreign = await newCase(other.clinicId, other.staffId);
    const cookie = await staffCookie(clinicId, staffId);
    const res = await app.inject({
      method: 'POST',
      url: `/api/staff/contacts/${foreign.contacts[0]!.contactId}/invite`,
      headers: { cookie },
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
  });
});
