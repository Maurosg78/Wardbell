import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { CLAIM_POLICY, ClaimService } from '../src/claims/claim-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { newSecretToken } from '../src/crypto/tokens.js';
import { DomainError } from '../src/domain-errors.js';
import { buildApp, SESSION_COOKIE } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
const notifier = new FakeNotifier();
let clock = new Date('2026-12-20T09:00:00Z');
const now = () => clock;
const base = { db, keys, audit, notifier, publicBaseUrl: 'https://wardbell.invalid', now };
const cases = new CaseService(base);
const claims = new ClaimService(base);
const companion = new CompanionService(db, keys, now, NO_PROOF);
const app = await buildApp({
  db,
  companion,
  claims,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
  claimRateLimitPerMinute: 10_000,
});

let clinicId: string;
let staffId: string;
let other: { clinicId: string; staffId: string };
let statusId: string;

const b64 = (n: number) => Buffer.alloc(32, n).toString('base64url');
const deviceKey = (n = 1) => ({ kty: 'EC', crv: 'P-256', x: b64(n), y: b64(n + 100) });

beforeAll(async () => {
  ({ clinicId, staffId } = await seedClinic(db));
  other = await seedClinic(db);
  const r = await db.query<{ id: string }>(
    `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order)
     VALUES ($1, 'admitted', 'info', 'Admitido', 'Admitted', 1) RETURNING id`,
    [clinicId],
  );
  statusId = r.rows[0]!.id;
});

afterAll(async () => {
  await app.close();
  await db.end();
});

async function caseWithContacts() {
  const { caseId } = await cases.createCase({
    clinicId,
    staffId,
    firstName: 'Carmen',
    lastInitial: 'R',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    contacts: [
      { phone: '+34600000201', role: 'primary', language: 'es' },
      { phone: '+34600000202', role: 'secondary', language: 'en' },
    ],
  });
  const r = await db.query<{ id: string; role: string }>(
    'SELECT id, role FROM contact WHERE case_id = $1',
    [caseId],
  );
  const by = (role: string) => r.rows.find((x) => x.role === role)!.id;
  return { caseId, primary: by('primary'), secondary: by('secondary') };
}

const claimBody = (token: string, n = 1) => ({
  token,
  devicePublicKey: deviceKey(n),
  privacyAccepted: true,
  language: 'es',
  whatsappOptIn: false,
});

const post = (url: string, payload: unknown) =>
  app.inject({ method: 'POST', url, payload: payload as object });

async function tokenId(contactId: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `SELECT id FROM claim_token WHERE contact_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [contactId],
  );
  return r.rows[0]!.id;
}

function sessionFrom(setCookie: string | string[] | undefined): string {
  const header = Array.isArray(setCookie) ? setCookie[0]! : setCookie!;
  expect(header).toMatch(/; Path=\/api; HttpOnly; Secure; SameSite=Strict$/);
  return /wb_session=([^;]+)/.exec(header)![1]!;
}

/** Full QR flow for one phone; returns its session token. */
async function linkByQr(contactId: string, n = 1): Promise<string> {
  const { token } = await claims.issueQr(clinicId, staffId, contactId);
  const req = await post('/api/claim/request', claimBody(token, n));
  expect(req.statusCode).toBe(202);
  const { requestSecret, shortCode } = req.json<{ requestSecret: string; shortCode: string }>();
  await claims.approve(clinicId, staffId, await tokenId(contactId), shortCode);
  const done = await post('/api/claim/poll', { requestSecret });
  expect(done.statusCode).toBe(200);
  return sessionFrom(done.headers['set-cookie']);
}

const expectDomain = async (p: Promise<unknown>, code: DomainError['code']) => {
  await expect(p).rejects.toSatisfy((e) => e instanceof DomainError && e.code === code);
};

describe('QR claim with tablet approval (F-02, D-018)', () => {
  it('links a phone only after staff approves its short code', async () => {
    const { primary } = await caseWithContacts();
    const { token, expiresAt } = await claims.issueQr(clinicId, staffId, primary);
    expect(expiresAt.getTime() - clock.getTime()).toBe(CLAIM_POLICY.qrMinutes * 60_000);

    const req = await post('/api/claim/request', claimBody(token));
    expect(req.statusCode).toBe(202);
    const { requestSecret, shortCode } = req.json<{ requestSecret: string; shortCode: string }>();
    expect(shortCode).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);

    const waiting = await post('/api/claim/poll', { requestSecret });
    expect(waiting.statusCode).toBe(202);
    expect(waiting.headers['set-cookie']).toBeUndefined();

    await claims.approve(clinicId, staffId, await tokenId(primary), shortCode.toLowerCase());
    const done = await post('/api/claim/poll', { requestSecret });
    const session = sessionFrom(done.headers['set-cookie']);

    const tl = await app.inject({
      url: '/api/companion/timeline',
      cookies: { [SESSION_COOKIE]: session },
    });
    expect(tl.statusCode).toBe(200);

    // The session is handed over exactly once.
    expect((await post('/api/claim/poll', { requestSecret })).statusCode).toBe(410);
    // The QR is now used.
    expect((await post('/api/claim/request', claimBody(token, 2))).statusCode).toBe(404);
  });

  it('records the companion consent, so notices start only then', async () => {
    const { caseId, primary } = await caseWithContacts();
    notifier.sent.length = 0;
    await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: statusId });
    expect(notifier.sent).toEqual([]);
    await linkByQr(primary);
    await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: statusId });
    expect(notifier.sent).toHaveLength(1);
  });

  it('A2: a photographed QR cannot be approved by mistake and dies after 15 min', async () => {
    const { primary } = await caseWithContacts();
    const { token } = await claims.issueQr(clinicId, staffId, primary);
    const real = (await post('/api/claim/request', claimBody(token, 1))).json<{
      requestSecret: string;
      shortCode: string;
    }>();
    const thief = (await post('/api/claim/request', claimBody(token, 2))).json<{
      requestSecret: string;
      shortCode: string;
    }>();
    await claims.approve(clinicId, staffId, await tokenId(primary), real.shortCode);
    expect((await post('/api/claim/poll', { requestSecret: thief.requestSecret })).statusCode).toBe(
      410,
    );
    expect((await post('/api/claim/poll', { requestSecret: real.requestSecret })).statusCode).toBe(
      200,
    );

    const late = await claims.issueQr(clinicId, staffId, primary);
    clock = new Date(clock.getTime() + CLAIM_POLICY.qrMinutes * 60_000 + 1);
    expect((await post('/api/claim/request', claimBody(late.token))).statusCode).toBe(404);
  });

  it('a wrong short code is rejected and audited', async () => {
    const { primary } = await caseWithContacts();
    const { token } = await claims.issueQr(clinicId, staffId, primary);
    const { shortCode } = (await post('/api/claim/request', claimBody(token))).json<{
      shortCode: string;
    }>();
    const wrong = shortCode === 'AAAA' ? 'BBBB' : 'AAAA';
    await expectDomain(
      claims.approve(clinicId, staffId, await tokenId(primary), wrong),
      'invalid_input',
    );
    const r = await db.query(
      `SELECT details FROM audit_event WHERE event_type = 'claim.rejected' ORDER BY id DESC LIMIT 1`,
    );
    expect(r.rows[0]).toEqual({ details: { reason: 'code_mismatch' } });
  });

  it('issuing a new QR cancels the previous one', async () => {
    const { primary } = await caseWithContacts();
    const first = await claims.issueQr(clinicId, staffId, primary);
    await claims.issueQr(clinicId, staffId, primary);
    expect((await post('/api/claim/request', claimBody(first.token))).statusCode).toBe(404);
  });

  it('no QR without an active authorisation, for removed contacts or across clinics', async () => {
    const { caseId, primary, secondary } = await caseWithContacts();
    await expectDomain(claims.issueQr(other.clinicId, other.staffId, primary), 'not_found');
    await expectDomain(claims.issueQr(clinicId, other.staffId, primary), 'forbidden');
    await cases.removeContact(clinicId, staffId, secondary);
    await expectDomain(claims.issueQr(clinicId, staffId, secondary), 'not_found');
    const pending = await claims.issueQr(clinicId, staffId, primary);
    await cases.revokeAuthorization(clinicId, staffId, caseId);
    await expectDomain(claims.issueQr(clinicId, staffId, primary), 'no_authorization');
    expect((await post('/api/claim/request', claimBody(pending.token))).statusCode).toBe(404);
  });

  it('approval is clinic-scoped and only for pending tokens', async () => {
    const { primary } = await caseWithContacts();
    await claims.issueQr(clinicId, staffId, primary);
    const id = await tokenId(primary);
    await expectDomain(claims.approve(other.clinicId, other.staffId, id, 'AAAA'), 'not_found');
    await expectDomain(claims.approve(clinicId, staffId, id, 'AAAA'), 'conflict');
  });
});

describe('device limit, revocation and primary contact (Q-15, A5, F-03)', () => {
  it(`allows ${String(CLAIM_POLICY.maxDevicesPerContact)} devices per contact`, async () => {
    const { primary } = await caseWithContacts();
    await linkByQr(primary, 1);
    await linkByQr(primary, 2);
    const { token } = await claims.issueQr(clinicId, staffId, primary);
    const { shortCode } = (await post('/api/claim/request', claimBody(token, 3))).json<{
      shortCode: string;
    }>();
    await expectDomain(
      claims.approve(clinicId, staffId, await tokenId(primary), shortCode),
      'conflict',
    );
  });

  it('A5: a revoked device loses access; the others keep it', async () => {
    const { primary } = await caseWithContacts();
    const lost = await linkByQr(primary, 1);
    const kept = await linkByQr(primary, 2);
    const d = await db.query<{ id: string }>(
      `SELECT d.id FROM device d JOIN companion_access a ON a.id = d.access_id WHERE a.contact_id = $1 ORDER BY d.created_at LIMIT 1`,
      [primary],
    );
    await claims.revokeDevice(clinicId, staffId, d.rows[0]!.id);
    expect(await companion.resolveSession(lost)).toBeNull();
    expect(await companion.resolveSession(kept)).not.toBeNull();
    await expectDomain(claims.revokeDevice(clinicId, staffId, d.rows[0]!.id), 'not_found');
    await expectDomain(
      claims.revokeDevice(other.clinicId, other.staffId, d.rows[0]!.id),
      'not_found',
    );
  });

  it('F-03: promoting a secondary demotes the current primary', async () => {
    const { caseId, primary, secondary } = await caseWithContacts();
    await claims.promoteToPrimary(clinicId, staffId, secondary);
    await claims.promoteToPrimary(clinicId, staffId, secondary); // idempotent
    const r = await db.query<{ id: string; role: string }>(
      'SELECT id, role FROM contact WHERE case_id = $1 ORDER BY role',
      [caseId],
    );
    expect(r.rows).toEqual([
      { id: secondary, role: 'primary' },
      { id: primary, role: 'secondary' },
    ]);
    await expectDomain(
      claims.promoteToPrimary(other.clinicId, other.staffId, primary),
      'not_found',
    );
  });
});

describe('invitation for an absent contact (§6.2, provisional)', () => {
  it('sends a neutral message whose link carries the token in the fragment', async () => {
    const { secondary } = await caseWithContacts();
    notifier.sent.length = 0;
    await claims.sendInvite(clinicId, staffId, secondary);
    const msg = notifier.sent[0]!;
    expect(msg).toMatchObject({
      to: '+34600000202',
      language: 'en',
      text: 'WardBell: you have an invitation to receive updates. Open it here:',
    });
    const url = new URL(msg.link);
    expect(url.pathname).toBe('/c/claim');
    expect(url.search).toBe('');
    const token = url.hash.slice(1);

    const first = await post('/api/claim/request', { ...claimBody(token), patientName: 'carmen' });
    expect(first.statusCode).toBe(200);
    const session = sessionFrom(first.headers['set-cookie']);
    expect(await companion.resolveSession(session)).toMatchObject({ contactId: secondary });

    // A1: a forwarded invitation is useless once used.
    expect(
      (await post('/api/claim/request', { ...claimBody(token, 2), patientName: 'Carmen' }))
        .statusCode,
    ).toBe(404);
  });

  it('records a failed invitation delivery', async () => {
    const failing = new ClaimService({
      ...base,
      notifier: { channel: 'fake', send: () => Promise.reject(new Error('down')) },
    });
    const { secondary } = await caseWithContacts();
    await failing.sendInvite(clinicId, staffId, secondary);
    const r = await db.query('SELECT result FROM notification_attempt WHERE contact_id = $1', [
      secondary,
    ]);
    expect(r.rows).toEqual([{ result: 'failed' }]);
  });
});

describe('abuse of the claim endpoints (A7, A8)', () => {
  it.each([
    ['unknown token', claimBody(newSecretToken())],
    ['malformed token', { ...claimBody('x'), token: 'x' }],
    ['privacy not accepted', { ...claimBody(newSecretToken()), privacyAccepted: false }],
    [
      'private key material',
      { ...claimBody(newSecretToken()), devicePublicKey: { ...deviceKey(), d: b64(9) } },
    ],
    ['extra fields', { ...claimBody(newSecretToken()), clinicId: 'x' }],
  ])('rejects %s without revealing why', async (_n, body) => {
    const res = await post('/api/claim/request', body);
    expect([400, 404]).toContain(res.statusCode);
    expect(Object.keys(res.json<object>())).toEqual(['error']);
  });

  it('polling with a bad secret is closed', async () => {
    expect((await post('/api/claim/poll', { requestSecret: 'nope' })).statusCode).toBe(410);
    expect((await post('/api/claim/poll', { requestSecret: newSecretToken() })).statusCode).toBe(
      410,
    );
  });

  it('A8: there is no GET route that could be triggered by a link preview', async () => {
    for (const url of ['/api/claim/request', '/api/claim/poll']) {
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
    }
  });

  it('A7: claim endpoints are limited to 10 attempts per minute per client', async () => {
    const limited = await buildApp({ db, claims, logLevel: 'silent' });
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) {
      codes.push(
        (
          await limited.inject({
            method: 'POST',
            url: '/api/claim/request',
            payload: claimBody(newSecretToken()),
          })
        ).statusCode,
      );
    }
    expect(codes.slice(0, 10).every((c) => c === 404)).toBe(true);
    expect(codes[10]).toBe(429);
    await limited.close();
  });
});
