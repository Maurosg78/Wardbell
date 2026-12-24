import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService, UNDO_WINDOW_MS, type CreateCaseInput } from '../src/cases/case-service.js';
import { CompanionService, type Timeline } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { DomainError } from '../src/domain-errors.js';
import { buildApp, SESSION_COOKIE } from '../src/http/app.js';
import { FakeNotifier, type Notifier } from '../src/notify/notifier.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
const notifier = new FakeNotifier();
let clock = new Date('2026-12-19T10:00:00Z');
const now = () => clock;
const cases = new CaseService({
  db,
  keys,
  audit,
  notifier,
  publicBaseUrl: 'https://wardbell.invalid',
  now,
});
const companion = new CompanionService(db, keys, now, NO_PROOF);
const app = await buildApp({ db, companion, logLevel: 'silent', rateLimitPerMinute: 1000 });

let clinicId: string;
let staffId: string;
let otherClinic: { clinicId: string; staffId: string };
const st: Record<string, string> = {};
const opt: Record<string, string> = {};

const PHONE_A = '+34600000101';
const PHONE_B = '+34600000102';

async function insert(sql: string, params: unknown[]): Promise<string> {
  const r = await db.query<{ id: string }>(`${sql} RETURNING id`, params);
  return r.rows[0]!.id;
}

beforeAll(async () => {
  ({ clinicId, staffId } = await seedClinic(db));
  otherClinic = await seedClinic(db);
  const status = (clinic: string, code: string, kind: string, es: string, en: string, n: number) =>
    insert(
      `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order) VALUES ($1,$2,$3,$4,$5,$6)`,
      [clinic, code, kind, es, en, n],
    );
  st.inOr = await status(clinicId, 'in_or', 'info', 'En quirófano', 'In the operating room', 1);
  st.come = await status(clinicId, 'come', 'action', 'Puede pasar', 'You may come in', 2);
  st.foreign = await status(otherClinic.clinicId, 'in_or', 'info', 'x', 'x', 1);
  const option = (variable: string, code: string, es: string, en: string) =>
    insert(
      `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order) VALUES ($1,$2,$3,$4,$5,1)`,
      [clinicId, variable, code, es, en],
    );
  opt.desk = await option('place', 'desk', 'Mostrador', 'Front desk');
  opt.d30 = await option('delay', 'd30', '30 min', '30 min');
});

afterAll(async () => {
  await app.close();
  await db.end();
});

type ContactIn = CreateCaseInput['contacts'][number];

async function newCase(
  contacts: ContactIn[] = [{ phone: PHONE_A, role: 'primary', language: 'es' }],
) {
  return cases.createCase({
    clinicId,
    staffId,
    firstName: 'Lucía',
    lastInitial: 'G',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    contacts,
  });
}

async function contactIds(caseId: string): Promise<string[]> {
  const r = await db.query<{ id: string }>(
    'SELECT id FROM contact WHERE case_id = $1 ORDER BY role',
    [caseId],
  );
  return r.rows.map((x) => x.id);
}

/** Simulates a consented companion with a linked device (milestone 2 builds the real claim). */
async function linkDevice(contactId: string): Promise<string> {
  await db.query('UPDATE contact SET companion_consent_at = now() WHERE id = $1', [contactId]);
  const accessId = await insert(`INSERT INTO companion_access (contact_id) VALUES ($1)`, [
    contactId,
  ]);
  const token = newSecretToken();
  await db.query(`INSERT INTO device (access_id, public_key, session_hash) VALUES ($1, 'k', $2)`, [
    accessId,
    hashToken(token),
  ]);
  return token;
}

const expectDomain = async (p: Promise<unknown>, code: DomainError['code']) => {
  await expect(p).rejects.toSatisfy((e) => e instanceof DomainError && e.code === code);
};

describe('createCase (F-01 technical base)', () => {
  it.each([
    ['no primary', { contacts: [{ phone: PHONE_A, role: 'secondary', language: 'es' }] }],
    [
      'two primaries',
      {
        contacts: [
          { phone: PHONE_A, role: 'primary', language: 'es' },
          { phone: PHONE_B, role: 'primary', language: 'es' },
        ],
      },
    ],
    ['bad phone', { contacts: [{ phone: '600000101', role: 'primary', language: 'es' }] }],
    ['digits in name', { firstName: 'Lucía 2' }],
    ['full surname', { lastInitial: 'García' }],
    ['unsupported language', { contacts: [{ phone: PHONE_A, role: 'primary', language: 'ca' }] }],
  ])('rejects invalid input: %s', async (_name, patch) => {
    const base = {
      clinicId,
      staffId,
      firstName: 'Lucía',
      lastInitial: 'G',
      authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
      contacts: [{ phone: PHONE_A, role: 'primary', language: 'es' }],
    };
    await expectDomain(cases.createCase({ ...base, ...patch } as never), 'invalid_input');
  });

  it('rejects staff from another clinic (RT-11)', async () => {
    await expectDomain(
      cases.createCase({
        clinicId,
        staffId: otherClinic.staffId,
        firstName: 'Lucía',
        lastInitial: 'G',
        authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
        contacts: [{ phone: PHONE_A, role: 'primary', language: 'es' }],
      }),
      'forbidden',
    );
  });

  it('stores names and phones only encrypted', async () => {
    const { caseId, publicCode } = await newCase();
    expect(publicCode).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    const dump = await db.query(
      `SELECT row_to_json(c)::text || (SELECT json_agg(ct)::text FROM contact ct WHERE ct.case_id = c.id)
              || (SELECT json_agg(a)::text FROM patient_authorization a WHERE a.case_id = c.id) AS t
         FROM patient_case c WHERE c.id = $1`,
      [caseId],
    );
    const text = String(dump.rows[0].t);
    for (const plain of ['Lucía', 'Lucia', PHONE_A, '600000101', 'Paciente']) {
      expect(text).not.toContain(plain);
    }
    const auditDump = JSON.stringify((await db.query('SELECT * FROM audit_event')).rows);
    expect(auditDump).not.toContain(caseId);
    expect(auditDump).not.toContain('Lucía');
  });
});

describe('sendStatus (F-06, F-04, D-009)', () => {
  it('rejects statuses and options not in this clinic catalogue', async () => {
    const { caseId } = await newCase();
    const base = { clinicId, staffId, caseId };
    await expectDomain(
      cases.sendStatus({ ...base, catalogStatusId: st.foreign! }),
      'invalid_input',
    );
    await expectDomain(
      cases.sendStatus({ ...base, catalogStatusId: st.inOr!, placeOptionId: opt.d30! }),
      'invalid_input',
    );
    await expectDomain(
      cases.sendStatus({ ...base, catalogStatusId: st.inOr!, delayOptionId: opt.desk! }),
      'invalid_input',
    );
  });

  it('rejects unknown or foreign cases', async () => {
    const { caseId } = await newCase();
    await expectDomain(
      cases.sendStatus({
        clinicId: otherClinic.clinicId,
        staffId: otherClinic.staffId,
        caseId,
        catalogStatusId: st.foreign!,
      }),
      'not_found',
    );
  });

  it('notifies only consented, active contacts with a neutral text and no token', async () => {
    const { caseId } = await newCase([
      { phone: PHONE_A, role: 'primary', language: 'es' },
      { phone: PHONE_B, role: 'secondary', language: 'en' },
    ]);
    const [primary] = await contactIds(caseId);
    await linkDevice(primary!);
    notifier.sent.length = 0;
    await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: st.inOr! });
    expect(notifier.sent).toEqual([
      {
        to: PHONE_A,
        language: 'es',
        text: 'WardBell: tiene un aviso nuevo.',
        link: 'https://wardbell.invalid/c',
      },
    ]);
    const attempts = await db.query(
      'SELECT channel, result FROM notification_attempt WHERE contact_id = $1',
      [primary],
    );
    expect(attempts.rows).toEqual([{ channel: 'fake', result: 'sent' }]);
  });

  it('records a failed attempt when the channel fails', async () => {
    const failing: Notifier = { channel: 'fake', send: () => Promise.reject(new Error('down')) };
    const svc = new CaseService({
      db,
      keys,
      audit,
      notifier: failing,
      publicBaseUrl: 'https://wardbell.invalid',
      now,
    });
    const { caseId } = await newCase();
    const [primary] = await contactIds(caseId);
    await linkDevice(primary!);
    await svc.sendStatus({ clinicId, staffId, caseId, catalogStatusId: st.inOr! });
    const r = await db.query('SELECT result FROM notification_attempt WHERE contact_id = $1', [
      primary,
    ]);
    expect(r.rows).toEqual([{ result: 'failed' }]);
  });

  it('undo works inside the window and not after (F-06)', async () => {
    const { caseId } = await newCase();
    const { eventId } = await cases.sendStatus({
      clinicId,
      staffId,
      caseId,
      catalogStatusId: st.inOr!,
    });
    await cases.undoStatus(clinicId, staffId, eventId);
    await expectDomain(cases.undoStatus(clinicId, staffId, eventId), 'not_found');
    const second = await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: st.inOr! });
    clock = new Date(clock.getTime() + UNDO_WINDOW_MS + 1);
    await expectDomain(cases.undoStatus(clinicId, staffId, second.eventId), 'undo_window_closed');
  });

  it('cannot send to a discharged case', async () => {
    const { caseId } = await newCase();
    await db.query(
      `UPDATE patient_case SET state = 'discharged', discharged_at = now(), access_expires_at = now() + interval '4 hours' WHERE id = $1`,
      [caseId],
    );
    await expectDomain(
      cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: st.inOr! }),
      'conflict',
    );
  });
});

describe('companion access and timeline (F-05)', () => {
  it('shows the timeline in the requested language, without undone events', async () => {
    const { caseId, publicCode } = await newCase();
    const [primary] = await contactIds(caseId);
    const token = await linkDevice(primary!);
    await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: st.inOr! });
    const undone = await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: st.inOr! });
    await cases.undoStatus(clinicId, staffId, undone.eventId);
    await cases.sendStatus({
      clinicId,
      staffId,
      caseId,
      catalogStatusId: st.come!,
      placeOptionId: opt.desk!,
      delayOptionId: opt.d30!,
    });

    const es = await app.inject({
      url: '/api/companion/timeline',
      cookies: { [SESSION_COOKIE]: token },
    });
    expect(es.statusCode).toBe(200);
    const body = es.json<Timeline>();
    expect(body).toMatchObject({ firstName: 'Lucía', caseCode: publicCode, language: 'es' });
    expect(body.entries.map((e) => e.label)).toEqual(['En quirófano', 'Puede pasar']);
    expect(body.entries[1]).toMatchObject({ kind: 'action', place: 'Mostrador', delay: '30 min' });

    const en = await app.inject({
      url: '/api/companion/timeline?lang=en',
      cookies: { [SESSION_COOKIE]: token },
    });
    expect(en.json<Timeline>().entries[1]).toMatchObject({
      label: 'You may come in',
      place: 'Front desk',
    });

    const odd = await app.inject({
      url: '/api/companion/timeline?lang=fr',
      cookies: { [SESSION_COOKIE]: token },
    });
    expect(odd.json<Timeline>().language).toBe('es');
  });

  it.each([
    ['no cookie', undefined],
    ['malformed cookie', 'abc'],
    ['unknown token', newSecretToken()],
  ])('denies access with %s and reveals nothing', async (_n, cookie) => {
    const res = await app.inject({
      url: '/api/companion/timeline',
      ...(cookie ? { cookies: { [SESSION_COOKIE]: cookie } } : {}),
    });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: 'no_access' });
  });

  it('A3: removing a contact cuts its access at once and stops its notices', async () => {
    const { caseId } = await newCase();
    const [primary] = await contactIds(caseId);
    const token = await linkDevice(primary!);
    expect(await companion.resolveSession(token)).not.toBeNull();
    await cases.removeContact(clinicId, staffId, primary!);
    expect(await companion.resolveSession(token)).toBeNull();
    notifier.sent.length = 0;
    await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: st.inOr! });
    expect(notifier.sent).toEqual([]);
    await expectDomain(cases.removeContact(clinicId, staffId, primary!), 'not_found');
  });

  it('A4: revoking the patient authorisation cuts every contact and blocks sending', async () => {
    const { caseId } = await newCase([
      { phone: PHONE_A, role: 'primary', language: 'es' },
      { phone: PHONE_B, role: 'secondary', language: 'en' },
    ]);
    const tokens = await Promise.all((await contactIds(caseId)).map(linkDevice));
    await cases.revokeAuthorization(clinicId, staffId, caseId);
    for (const t of tokens) expect(await companion.resolveSession(t)).toBeNull();
    await expectDomain(
      cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: st.inOr! }),
      'no_authorization',
    );
    await expectDomain(cases.revokeAuthorization(clinicId, staffId, caseId), 'not_found');
  });

  it('another clinic cannot revoke or remove (RT-11)', async () => {
    const { caseId } = await newCase();
    const [primary] = await contactIds(caseId);
    const o = otherClinic;
    await expectDomain(cases.revokeAuthorization(o.clinicId, o.staffId, caseId), 'not_found');
    await expectDomain(cases.removeContact(o.clinicId, o.staffId, primary!), 'not_found');
    await expectDomain(cases.caseKey(db, o.clinicId, caseId), 'not_found');
  });

  it('A6: access ends when the case access expires', async () => {
    const { caseId } = await newCase();
    const [primary] = await contactIds(caseId);
    const token = await linkDevice(primary!);
    await db.query(
      `UPDATE patient_case SET state = 'discharged', discharged_at = $2, access_expires_at = $3 WHERE id = $1`,
      [caseId, clock, new Date(clock.getTime() + 60_000)],
    );
    expect(await companion.resolveSession(token)).not.toBeNull();
    clock = new Date(clock.getTime() + 60_001);
    expect(await companion.resolveSession(token)).toBeNull();
  });

  it('maps domain errors to generic HTTP errors', async () => {
    const local = await buildApp({ db, logLevel: 'silent' });
    local.get('/x', () => {
      throw new DomainError('forbidden', 'internal reason');
    });
    const res = await local.inject({ url: '/x' });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: 'forbidden' });
    await local.close();
  });
});
