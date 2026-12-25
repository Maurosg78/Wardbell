import { generateKeyPairSync, randomBytes, sign, webcrypto, type KeyObject } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { BellService } from '../src/bell/bell-service.js';
import { CaseService } from '../src/cases/case-service.js';
import { ClaimService } from '../src/claims/claim-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { PROOF_HEADER, proofMessage } from '../src/companion/device-proof.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { buildApp, SESSION_COOKIE } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { seedClinic, testDb, testKey } from './helpers.js';

// ADR 0011: the session cookie alone does nothing; each request is signed by the device key.
const db = testDb();
const keys = new LocalKeyService(testKey());
let clock = new Date('2026-12-24T10:00:00Z');
const now = () => clock;
const audit = new AuditLog(testKey());
const base = {
  db,
  keys,
  audit,
  notifier: new FakeNotifier(),
  publicBaseUrl: 'https://wardbell.invalid',
  now,
};
const cases = new CaseService(base);
const claims = new ClaimService(base);
const app = await buildApp({
  db,
  companion: new CompanionService(db, keys, now), // strict by default
  claims,
  bell: new BellService(db, audit, now),
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
  claimRateLimitPerMinute: 10_000,
});

let clinicId: string;
let staffId: string;

beforeAll(async () => {
  ({ clinicId, staffId } = await seedClinic(db));
  await db.query('UPDATE clinic SET bell_enabled = true WHERE id = $1', [clinicId]);
});
afterAll(async () => {
  await app.close();
  await db.end();
});

type Phone = { privateKey: KeyObject; session: string };

/** A phone with a real key pair, linked through the QR flow. */
async function linkedPhone(given?: Record<string, string>): Promise<Phone> {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const { caseId } = await cases.createCase({
    clinicId,
    staffId,
    firstName: 'Carmen',
    lastInitial: 'R',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    contacts: [{ phone: '+34600000301', role: 'primary', language: 'es' }],
  });
  const c = await db.query<{ id: string }>('SELECT id FROM contact WHERE case_id = $1', [caseId]);
  const contactId = c.rows[0]!.id;
  const { token } = await claims.issueQr(clinicId, staffId, contactId);
  const jwk = publicKey.export({ format: 'jwk' });
  const req = await app.inject({
    method: 'POST',
    url: '/api/claim/request',
    payload: {
      token,
      devicePublicKey: given ?? { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
      privacyAccepted: true,
      language: 'es',
      whatsappOptIn: false,
    },
  });
  const { requestSecret, shortCode } = req.json<{ requestSecret: string; shortCode: string }>();
  const t = await db.query<{ id: string }>(
    'SELECT id FROM claim_token WHERE contact_id = $1 ORDER BY created_at DESC LIMIT 1',
    [contactId],
  );
  await claims.approve(clinicId, staffId, t.rows[0]!.id, shortCode);
  const done = await app.inject({
    method: 'POST',
    url: '/api/claim/poll',
    payload: { requestSecret },
  });
  const session = /wb_session=([^;]+)/.exec(String(done.headers['set-cookie']))![1]!;
  return { privateKey, session };
}

function proof(
  phone: Phone,
  method: string,
  url: string,
  opts: { seconds?: number; nonce?: string; key?: KeyObject } = {},
): string {
  const seconds = opts.seconds ?? Math.floor(clock.getTime() / 1000);
  const nonce = opts.nonce ?? randomBytes(16).toString('base64url');
  const message = proofMessage(method, url, seconds, nonce);
  const sig = sign('sha256', Buffer.from(message), {
    key: opts.key ?? phone.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `v1.${seconds}.${nonce}.${sig.toString('base64url')}`;
}

const timeline = (phone: Phone, header?: string, url = '/api/companion/timeline') =>
  app.inject({
    method: 'GET',
    url,
    cookies: { [SESSION_COOKIE]: phone.session },
    headers: header ? { [PROOF_HEADER]: header } : {},
  });

describe('proof of possession of the device key (ADR 0011)', () => {
  it('serves a request signed by the device that linked', async () => {
    const phone = await linkedPhone();
    const url = '/api/companion/timeline';
    expect((await timeline(phone, proof(phone, 'GET', url))).statusCode).toBe(200);
  });

  it('accepts what the browser produces: WebCrypto ECDSA, raw r||s, JWK public key', async () => {
    const { subtle } = webcrypto;
    const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
      'sign',
      'verify',
    ]);
    const jwk = await subtle.exportKey('jwk', pair.publicKey);
    // Link a phone whose key is that WebCrypto key, then sign the way the page does.
    const phone = await linkedPhone({ kty: jwk.kty!, crv: jwk.crv!, x: jwk.x!, y: jwk.y! });
    const url = '/api/companion/timeline';
    const seconds = Math.floor(clock.getTime() / 1000);
    const nonce = randomBytes(16).toString('base64url');
    const text = proofMessage('GET', url, seconds, nonce);
    const sig = await subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.privateKey,
      new TextEncoder().encode(text),
    );
    const header = `v1.${seconds}.${nonce}.${Buffer.from(sig).toString('base64url')}`;
    expect((await timeline(phone, header)).statusCode).toBe(200);
  });

  it('the bell is protected too: no signature, no ring; a valid one rings once', async () => {
    const phone = await linkedPhone();
    const ring = (header?: string) =>
      app.inject({
        method: 'POST',
        url: '/api/companion/bell',
        cookies: { [SESSION_COOKIE]: phone.session },
        headers: header ? { [PROOF_HEADER]: header } : {},
      });
    expect((await ring()).statusCode).toBe(401);
    // A signature made for the timeline (a GET) cannot ring the bell.
    expect((await ring(proof(phone, 'GET', '/api/companion/bell'))).statusCode).toBe(401);
    const header = proof(phone, 'POST', '/api/companion/bell');
    expect((await ring(header)).statusCode).toBe(201);
    expect((await ring(header)).statusCode).toBe(401); // the same signature again
    const rings = await db.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM bell_request WHERE case_id = (SELECT case_id FROM contact WHERE id = (SELECT contact_id FROM companion_access ORDER BY created_at DESC LIMIT 1))',
    );
    expect(rings.rows[0]!.n).toBe(1);
  });

  it('refuses a stolen cookie with no signature', async () => {
    const phone = await linkedPhone();
    const res = await timeline(phone);
    expect(res.statusCode).toBe(401);
    expect(res.headers['x-wb-time']).toBeDefined(); // lets a phone with a wrong clock retry
  });

  it('refuses a signature made by another key', async () => {
    const phone = await linkedPhone();
    const thief = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey;
    const url = '/api/companion/timeline';
    expect((await timeline(phone, proof(phone, 'GET', url, { key: thief }))).statusCode).toBe(401);
  });

  it('refuses a replayed signature', async () => {
    const phone = await linkedPhone();
    const url = '/api/companion/timeline';
    const header = proof(phone, 'GET', url);
    expect((await timeline(phone, header)).statusCode).toBe(200);
    expect((await timeline(phone, header)).statusCode).toBe(401);
  });

  it('refuses a signature moved to another request or another device', async () => {
    const phone = await linkedPhone();
    const other = await linkedPhone();
    const header = proof(phone, 'GET', '/api/companion/timeline?lang=es');
    expect((await timeline(phone, header, '/api/companion/timeline?lang=en')).statusCode).toBe(401);
    const h2 = proof(phone, 'GET', '/api/companion/timeline');
    expect((await timeline(other, h2)).statusCode).toBe(401);
  });

  it('refuses an old or future signature, and accepts the window', async () => {
    const phone = await linkedPhone();
    const url = '/api/companion/timeline';
    const t = Math.floor(clock.getTime() / 1000);
    expect((await timeline(phone, proof(phone, 'GET', url, { seconds: t - 300 }))).statusCode).toBe(
      401,
    );
    expect((await timeline(phone, proof(phone, 'GET', url, { seconds: t + 300 }))).statusCode).toBe(
      401,
    );
    expect((await timeline(phone, proof(phone, 'GET', url, { seconds: t - 60 }))).statusCode).toBe(
      200,
    );
  });

  it('refuses malformed headers', async () => {
    const phone = await linkedPhone();
    for (const bad of ['', 'v1.x', 'v2.1.2.3', 'a'.repeat(400)]) {
      expect((await timeline(phone, bad || undefined)).statusCode).toBe(401);
    }
  });

  it('forgets old nonces but never accepts a repeat inside the window', async () => {
    const phone = await linkedPhone();
    const url = '/api/companion/timeline';
    await timeline(phone, proof(phone, 'GET', url));
    clock = new Date(clock.getTime() + 10 * 60_000);
    await timeline(phone, proof(phone, 'GET', url));
    const left = await db.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM device_proof_nonce WHERE seen_at < $1',
      [new Date(clock.getTime() - 5 * 60_000)],
    );
    expect(left.rows[0]!.n).toBe(0);
  });
});
