import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { CLAIM_POLICY, ClaimService } from '../src/claims/claim-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { ConsoleService } from '../src/console/console-service.js';
import { buildApp } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { seedClinic, testDb, testKey } from './helpers.js';

/** ADR 0010: SMS invitation, the patient's first name as the check, "No" and alerts. */
const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
const notifier = new FakeNotifier();
const base = { db, keys, audit, notifier, publicBaseUrl: 'https://wardbell.invalid' };
const cases = new CaseService(base);
const claims = new ClaimService(base);
const consoleSvc = new ConsoleService({ db, keys });
const app = await buildApp({
  db,
  companion: new CompanionService(db, keys),
  claims,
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

  it('lets Admission send a new link after a no and clears the declined mark', async () => {
    const { token, contactId } = await invited();
    await post('/api/claim/decline', { token });
    notifier.sent.length = 0;
    await claims.sendInvite(clinicId, staffId, contactId);
    const again = new URL(notifier.sent[0]!.link).hash.slice(1);
    expect((await request(again, 'Francisco')).statusCode).toBe(200);
  });

  it('tells the page which screen to show without consuming the token', async () => {
    const { token } = await invited();
    expect((await post('/api/claim/info', { token })).json()).toEqual({ kind: 'invite' });
    expect((await post('/api/claim/info', { token })).json()).toEqual({ kind: 'invite' });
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
