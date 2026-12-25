import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DomainError } from '../src/domain-errors.js';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { CLAIM_POLICY, ClaimService } from '../src/claims/claim-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { ConsoleService } from '../src/console/console-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { buildApp, STAFF_COOKIE } from '../src/http/app.js';
import { StaffSessionService } from '../src/staff/staff-session-service.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

/** ADR 0010: SMS invitation, the patient's first name as the check, "No" and alerts. */
const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
const notifier = new FakeNotifier();
const base = { db, keys, audit, notifier, publicBaseUrl: 'https://wardbell.invalid' };
const cases = new CaseService(base);
const claims = new ClaimService(base);
const consoleSvc = new ConsoleService({ db, keys });
const staffSvc = new StaffSessionService({ db, audit });
const app = await buildApp({
  db,
  companion: new CompanionService(db, keys, undefined, NO_PROOF),
  claims,
  cases,
  console: consoleSvc,
  staff: staffSvc,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
  claimRateLimitPerMinute: 10_000,
});

let clinicId: string;
let staffId: string;

beforeAll(async () => {
  ({ clinicId, staffId } = await seedClinic(db));
});
afterAll(async () => {
  await app.close();
  await db.end();
});

const b64 = (n: number) => Buffer.alloc(32, n).toString('base64url');
const key = (n = 1) => ({ kty: 'EC', crv: 'P-256', x: b64(n), y: b64(n + 100) });
const post = (url: string, payload: unknown) =>
  app.inject({ method: 'POST', url, payload: payload as object });
const request = (token: string, patientName?: string, n = 1) =>
  post('/api/claim/request', {
    token,
    devicePublicKey: key(n),
    privacyAccepted: true,
    language: 'es',
    whatsappOptIn: false,
    ...(patientName === undefined ? {} : { patientName }),
  });

async function invited(opts: { knownAs?: string } = {}) {
  const { caseId, contacts } = await cases.createCase({
    clinicId,
    staffId,
    firstName: 'Francisco',
    lastInitial: 'R',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.2', channel: 'tablet' },
    contacts: [
      {
        phone: '+34600000301',
        role: 'primary',
        language: 'es',
        name: 'Ana Prueba',
        ...(opts.knownAs ? { knownAs: opts.knownAs } : {}),
      },
    ],
  });
  const contactId = contacts[0]!.contactId;
  notifier.sent.length = 0;
  await claims.sendInvite(clinicId, staffId, contactId);
  const token = new URL(notifier.sent[0]!.link).hash.slice(1);
  return { caseId, contactId, token };
}

describe('invitation by SMS', () => {
  it('does not link a phone without the patient first name', async () => {
    const { token } = await invited();
    expect((await request(token)).statusCode).toBe(400);
    expect((await request(token, 'Luis')).json()).toEqual({
      status: 'name_mismatch',
      attemptsLeft: CLAIM_POLICY.maxNameAttempts - 1,
    });
    expect((await request(token, 'francisco')).statusCode).toBe(200);
  });

  it('never says how close a wrong attempt was and does not reveal the name', async () => {
    const { token: t2 } = await invited();
    const miss = await request(t2, 'Mariano');
    expect(JSON.stringify(miss.json())).not.toMatch(/Francisco|francisco/);
    expect(Object.keys(miss.json<object>()).sort()).toEqual(['attemptsLeft', 'status']);
  });

  it('accepts the name the patient asked to be known by', async () => {
    const { token } = await invited({ knownAs: 'Paco' });
    expect((await request(token, 'Paco')).statusCode).toBe(200);
  });

  it('cancels the link after three wrong names and tells Admission', async () => {
    const { token, contactId } = await invited();
    expect((await request(token, 'Luis')).json()).toMatchObject({ attemptsLeft: 2 });
    expect((await request(token, 'Pedro')).json()).toMatchObject({ attemptsLeft: 1 });
    expect((await request(token, 'Mario')).json()).toEqual({ status: 'blocked' });
    // Even the right name no longer works: the link is cancelled.
    expect((await request(token, 'Francisco')).statusCode).toBe(404);
    const snap = await consoleSvc.snapshot({ clinicId, staffId, role: 'admission' } as never);
    expect(snap.alerts).toMatchObject([{ kind: 'name_failed', contactName: 'Ana Prueba' }]);
    expect(
      snap.cases.flatMap((c) => c.contacts).find((c) => c.contactId === contactId)?.status,
    ).toBe('blocked');
  });

  it('"No" cancels the link, sends nothing else and tells Admission', async () => {
    const { token, contactId } = await invited();
    expect((await post('/api/claim/decline', { token })).statusCode).toBe(200);
    expect((await request(token, 'Francisco')).statusCode).toBe(404);
    const row = await db.query('SELECT declined_at FROM contact WHERE id = $1', [contactId]);
    expect(row.rows[0]!.declined_at).not.toBeNull();
    const snap = await consoleSvc.snapshot({ clinicId, staffId, role: 'admission' } as never);
    expect(snap.alerts.some((a) => a.kind === 'declined')).toBe(true);
    // Nobody can decline twice or with a token that does not exist.
    expect((await post('/api/claim/decline', { token })).statusCode).toBe(404);
  });

  it('respects a "No": no new link, no new QR and no more SMS, whoever asks', async () => {
    const { token, contactId } = await invited();
    await post('/api/claim/decline', { token });
    notifier.sent.length = 0;
    await expect(claims.sendInvite(clinicId, staffId, contactId)).rejects.toMatchObject({
      code: 'conflict',
    });
    await expect(claims.issueQr(clinicId, staffId, contactId)).rejects.toMatchObject({
      code: 'conflict',
    });
    expect(notifier.sent).toEqual([]);
    const row = await db.query('SELECT declined_at FROM contact WHERE id = $1', [contactId]);
    expect(row.rows[0]!.declined_at).not.toBeNull();
    const snap = await consoleSvc.snapshot({ clinicId, staffId, role: 'admission' } as never);
    const contact = snap.cases.flatMap((c) => c.contacts).find((c) => c.contactId === contactId);
    expect(contact?.status).toBe('declined');
  });

  it('a link that outlives a "No" is useless: the token check refuses declined contacts', async () => {
    const { token, contactId } = await invited();
    // What a lost race would leave behind: a live link on a contact who said no.
    await db.query('UPDATE contact SET declined_at = now() WHERE id = $1', [contactId]);
    expect((await request(token, 'Francisco')).statusCode).toBe(404);
    expect((await post('/api/claim/info', { token })).statusCode).toBe(404);
    expect((await post('/api/claim/decline', { token })).statusCode).toBe(404);
  });

  it('a "No" prevails even when a resend replaced the link first', async () => {
    for (let i = 0; i < 12; i += 1) {
      const { token, contactId } = await invited();
      const [declined, resent] = await Promise.allSettled([
        post('/api/claim/decline', { token }),
        claims.sendInvite(clinicId, staffId, contactId),
      ]);
      expect(declined.status).toBe('fulfilled');
      expect((declined as PromiseFulfilledResult<{ statusCode: number }>).value.statusCode).toBe(
        200,
      );
      if (resent.status === 'rejected') expect(resent.reason).toBeInstanceOf(DomainError);
      const c = await db.query<{ declined_at: Date | null; open: number }>(
        `SELECT declined_at,
                (SELECT count(*)::int FROM claim_token WHERE contact_id = $1 AND state IN ('issued','pending_approval')) AS open
           FROM contact WHERE id = $1`,
        [contactId],
      );
      expect(c.rows[0]?.declined_at).not.toBeNull();
      expect(c.rows[0]?.open).toBe(0);
    }
  });

  it('a "No" pressed on a link that a resend already replaced is still recorded', async () => {
    const { token, contactId } = await invited();
    await claims.sendInvite(clinicId, staffId, contactId); // cancels the old link
    expect((await post('/api/claim/decline', { token })).statusCode).toBe(200);
    const c = await db.query<{ declined_at: Date | null }>(
      'SELECT declined_at FROM contact WHERE id = $1',
      [contactId],
    );
    expect(c.rows[0]?.declined_at).not.toBeNull();
  });

  it('lets Admission send a new link after three wrong names (that was not a "No")', async () => {
    const { token, contactId } = await invited();
    for (const n of ['Luis', 'Pedro', 'Mario']) await request(token, n);
    notifier.sent.length = 0;
    await claims.sendInvite(clinicId, staffId, contactId);
    const again = new URL(notifier.sent[0]!.link).hash.slice(1);
    expect((await request(again, 'Francisco')).statusCode).toBe(200);
  });

  it('tells the page which screen to show without consuming the token', async () => {
    const { token } = await invited();
    expect((await post('/api/claim/info', { token })).json()).toEqual({
      kind: 'invite',
      clinicName: 'Clínica Ficticia',
    });
    expect((await post('/api/claim/info', { token })).json()).toEqual({
      kind: 'invite',
      clinicName: 'Clínica Ficticia',
    });
    expect((await post('/api/claim/info', { token: 'x' })).statusCode).toBe(404);
  });

  it('shows "unopened" until the first phone is linked, and never the phone number', async () => {
    const { token, contactId } = await invited();
    const view = async () => {
      const snap = await consoleSvc.snapshot({ clinicId, staffId, role: 'nurse' } as never);
      return snap.cases.flatMap((c) => c.contacts).find((c) => c.contactId === contactId)!;
    };
    expect(await view()).toMatchObject({ status: 'unopened', name: 'Ana Prueba' });
    await request(token, 'Francisco');
    expect((await view()).status).toBe('linked');
    expect(JSON.stringify(await view())).not.toContain('600000301');
    const nurse = await consoleSvc.snapshot({ clinicId, staffId, role: 'nurse' } as never);
    expect(nurse.alerts).toEqual([]);
  });

  it('records how the patient authorised and who attended', async () => {
    const { caseId } = await invited();
    const r = await db.query(
      'SELECT channel, attended_by FROM patient_authorization WHERE case_id = $1',
      [caseId],
    );
    expect(r.rows).toEqual([{ channel: 'tablet', attended_by: staffId }]);
  });

  it('keeps names out of the audit log', async () => {
    const { token } = await invited();
    await request(token, 'Luis');
    const r = await db.query(`SELECT details::text AS d FROM audit_event WHERE clinic_id = $1`, [
      clinicId,
    ]);
    const text = r.rows.map((x: { d: string }) => x.d).join('');
    expect(text).not.toMatch(/Luis|Francisco|Ana Prueba/);
  });

  it('refuses a tablet authorisation for a contact without a name', async () => {
    await expect(
      cases.createCase({
        clinicId,
        staffId,
        firstName: 'Carmen',
        lastInitial: 'R',
        authorization: { grantedBy: 'Paciente', textVersion: 'v0.2', channel: 'tablet' },
        contacts: [{ phone: '+34600000302', role: 'primary', language: 'es' }],
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

async function cookieFor(id: string): Promise<string> {
  const token = newSecretToken();
  await db.query('UPDATE staff_session SET revoked_at = now() WHERE staff_id = $1', [id]);
  await db.query(
    `INSERT INTO staff_session (staff_id, token_hash, created_at, last_seen_at, expires_at)
     VALUES ($1,$2,now(),now(),now() + interval '8 hours')`,
    [id, hashToken(token)],
  );
  return `${STAFF_COOKIE}=${token}`;
}

const body = (channel: string) => ({
  firstName: 'Francisco',
  lastInitial: 'R',
  authorization: { grantedBy: 'Paciente', textVersion: 'v0.2-borrador', channel },
  contacts: [
    { phone: '+34600000401', role: 'primary', language: 'es', name: 'Ana Prueba' },
    { phone: '+34600000402', role: 'secondary', language: 'en', name: 'Luis Prueba' },
  ],
});

describe('Admission console (HTTP)', () => {
  it('sends one neutral SMS per contact when the patient authorised on the tablet', async () => {
    const cookie = await cookieFor(staffId);
    notifier.sent.length = 0;
    const res = await app.inject({
      method: 'POST',
      url: '/api/staff/cases',
      headers: { cookie },
      payload: body('tablet'),
    });
    expect(res.statusCode).toBe(201);
    const created = res.json<{ invites: { result: string }[] }>();
    expect(created.invites.map((i) => i.result)).toEqual(['sent', 'sent']);
    expect(notifier.sent.map((m) => m.to).sort()).toEqual(['+34600000401', '+34600000402']);
    for (const m of notifier.sent) {
      expect(m.text).not.toMatch(/Francisco|Ana|Luis|clínica|cirug/i);
      expect(new URL(m.link).pathname).toBe('/c/claim');
    }
  });

  it('reports a failed delivery instead of hiding it', async () => {
    const failing = new ClaimService({
      ...base,
      notifier: { channel: 'fake', send: () => Promise.reject(new Error('down')) },
    });
    const app2 = await buildApp({
      db,
      companion: new CompanionService(db, keys, undefined, NO_PROOF),
      claims: failing,
      cases,
      staff: staffSvc,
      logLevel: 'silent',
      rateLimitPerMinute: 10_000,
      claimRateLimitPerMinute: 10_000,
    });
    const res = await app2.inject({
      method: 'POST',
      url: '/api/staff/cases',
      headers: { cookie: await cookieFor(staffId) },
      payload: body('tablet'),
    });
    expect(res.json<{ invites: { result: string }[] }>().invites.map((i) => i.result)).toEqual([
      'failed',
      'failed',
    ]);
    await app2.close();
  });

  it('sends nothing when staff recorded the authorisation the old way', async () => {
    notifier.sent.length = 0;
    const res = await app.inject({
      method: 'POST',
      url: '/api/staff/cases',
      headers: { cookie: await cookieFor(staffId) },
      payload: body('staff_recorded'),
    });
    expect(res.statusCode).toBe(201);
    expect(notifier.sent).toEqual([]);
  });

  it('never puts a phone number in the console snapshot', async () => {
    const cookie = await cookieFor(staffId);
    await app.inject({
      method: 'POST',
      url: '/api/staff/cases',
      headers: { cookie },
      payload: body('tablet'),
    });
    const res = await app.inject({ method: 'GET', url: '/api/staff/console', headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toMatch(/\+346000004|600000401/);
    expect(res.body).toContain('Ana Prueba');
  });

  it('lets only Admission or the administrator close an alert, and only in their clinic', async () => {
    const { token, caseId } = await invited();
    await post('/api/claim/decline', { token });
    const alert = await db.query<{ id: string }>(
      'SELECT id FROM admission_alert WHERE case_id = $1',
      [caseId],
    );
    const alertId = alert.rows[0]!.id;
    const nurse = await db.query<{ id: string }>(
      `INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1,'nurse','Nora Prueba') RETURNING id`,
      [clinicId],
    );
    const nurseRes = await app.inject({
      method: 'POST',
      url: `/api/staff/alerts/${alertId}/seen`,
      headers: { cookie: await cookieFor(nurse.rows[0]!.id) },
      payload: {},
    });
    expect(nurseRes.statusCode).toBe(403);
    const foreign = await seedClinic(db);
    const foreignRes = await app.inject({
      method: 'POST',
      url: `/api/staff/alerts/${alertId}/seen`,
      headers: { cookie: await cookieFor(foreign.staffId) },
      payload: {},
    });
    expect(foreignRes.statusCode).toBe(404);
    const ok = await app.inject({
      method: 'POST',
      url: `/api/staff/alerts/${alertId}/seen`,
      headers: { cookie: await cookieFor(staffId) },
      payload: {},
    });
    expect(ok.statusCode).toBe(200);
    const snap = await consoleSvc.snapshot({ clinicId, staffId, role: 'admission' } as never);
    expect(snap.alerts.some((a) => a.alertId === alertId)).toBe(false);
  });

  it('withdraws a person at once: their phone stops seeing anything', async () => {
    const { token, contactId } = await invited();
    const linked = await request(token, 'Francisco');
    const cookie = /wb_session=([^;]+)/.exec(String(linked.headers['set-cookie']))![1]!;
    const companion = new CompanionService(db, keys, undefined, NO_PROOF);
    expect(await companion.resolveSession(cookie)).not.toBeNull();
    const res = await app.inject({
      method: 'POST',
      url: `/api/staff/contacts/${contactId}/remove`,
      headers: { cookie: await cookieFor(staffId) },
      payload: {},
    });
    expect(res.statusCode).toBe(200);
    expect(await companion.resolveSession(cookie)).toBeNull();
  });

  it('only staff of the same clinic with a withdrawing role can withdraw someone', async () => {
    const { contactId } = await invited();
    const foreign = await seedClinic(db);
    const url = `/api/staff/contacts/${contactId}/remove`;
    const other = await app.inject({
      method: 'POST',
      url,
      headers: { cookie: await cookieFor(foreign.staffId) },
      payload: {},
    });
    expect(other.statusCode).toBe(404);
    const nurse = await db.query<{ id: string }>(
      `INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1,'nurse','Nora Dos') RETURNING id`,
      [clinicId],
    );
    const forbidden = await app.inject({
      method: 'POST',
      url,
      headers: { cookie: await cookieFor(nurse.rows[0]!.id) },
      payload: {},
    });
    expect(forbidden.statusCode).toBe(403);
  });
});
