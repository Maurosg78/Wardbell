import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { DomainError } from '../src/domain-errors.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { PurgeService } from '../src/purge/purge-service.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
let clock = new Date('2026-12-21T08:00:00Z');
const now = () => clock;
const notifier = new FakeNotifier();
const cases = new CaseService({
  db,
  keys,
  audit,
  notifier,
  publicBaseUrl: 'https://wardbell.invalid',
  now,
});
const companion = new CompanionService(db, keys, now, NO_PROOF);
const purge = new PurgeService(db, keys, audit, now);

let clinicId: string;
let staffId: string;
let other: { clinicId: string; staffId: string };
let statusId: string;
let deskId: string;

beforeAll(async () => {
  ({ clinicId, staffId } = await seedClinic(db));
  other = await seedClinic(db);
  const r = await db.query<{ id: string }>(
    `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order)
     VALUES ($1, 'discharge', 'info', 'Alta', 'Discharged', 1) RETURNING id`,
    [clinicId],
  );
  statusId = r.rows[0]!.id;
  const d = await db.query<{ id: string }>(
    `INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1, 'desk', 'Mostrador Prueba') RETURNING id`,
    [clinicId],
  );
  deskId = d.rows[0]!.id;
});
afterAll(() => db.end());

const expectDomain = async (p: Promise<unknown>, code: DomainError['code']) => {
  await expect(p).rejects.toSatisfy((e) => e instanceof DomainError && e.code === code);
};

/** A case with a linked, consented primary contact, one status and one notice. */
async function liveCase(): Promise<{ caseId: string; session: string }> {
  const { caseId } = await cases.createCase({
    clinicId,
    staffId,
    firstName: 'Inés',
    lastInitial: 'M',
    authorization: { grantedBy: 'Paciente Inés', textVersion: 'v0.1' },
    contacts: [{ phone: '+34600000301', role: 'primary', language: 'es' }],
  });
  const ct = await db.query<{ id: string }>('SELECT id FROM contact WHERE case_id = $1', [caseId]);
  const contactId = ct.rows[0]!.id;
  await db.query('UPDATE contact SET companion_consent_at = now() WHERE id = $1', [contactId]);
  const a = await db.query<{ id: string }>(
    'INSERT INTO companion_access (contact_id) VALUES ($1) RETURNING id',
    [contactId],
  );
  const session = newSecretToken();
  await db.query(`INSERT INTO device (access_id, public_key, session_hash) VALUES ($1, 'k', $2)`, [
    a.rows[0]!.id,
    hashToken(session),
  ]);
  await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: statusId });
  return { caseId, session };
}

const TABLES = [
  'patient_case',
  'case_key',
  'patient_authorization',
  'contact',
  'claim_token',
  'companion_access',
  'status_event',
  'bell_request',
  'notification_attempt',
];

/** Every row of every case table, as text, to look for leftovers. */
async function dumpAll(): Promise<string> {
  const parts: string[] = [];
  for (const t of [...TABLES, 'device', 'claim_request', 'audit_event']) {
    const r = await db.query(`SELECT coalesce(json_agg(x)::text, '') AS t FROM ${t} x`);
    parts.push(String(r.rows[0].t));
  }
  return parts.join('\n');
}

describe('discharge (F-10, D-014)', () => {
  it('sets access expiry to discharge + the clinic TTL (4 h by default)', async () => {
    const { caseId } = await liveCase();
    const { accessExpiresAt } = await purge.discharge(clinicId, staffId, caseId);
    expect(accessExpiresAt.getTime() - clock.getTime()).toBe(240 * 60_000);
    await expectDomain(purge.discharge(clinicId, staffId, caseId), 'not_found');
  });

  it('honours a shorter clinic TTL', async () => {
    await db.query('UPDATE clinic SET access_ttl_minutes = 60 WHERE id = $1', [clinicId]);
    try {
      const { caseId } = await liveCase();
      const { accessExpiresAt } = await purge.discharge(clinicId, staffId, caseId);
      expect(accessExpiresAt.getTime() - clock.getTime()).toBe(60 * 60_000);
    } finally {
      await db.query('UPDATE clinic SET access_ttl_minutes = 240 WHERE id = $1', [clinicId]);
    }
  });

  it('is clinic-scoped', async () => {
    const { caseId } = await liveCase();
    await expectDomain(purge.discharge(other.clinicId, other.staffId, caseId), 'not_found');
    await expectDomain(purge.discharge(clinicId, other.staffId, caseId), 'forbidden');
    await expectDomain(purge.prepareExport(other.clinicId, other.staffId, caseId), 'not_found');
  });
});

describe('purge (F-10, RT-07, local A15 check)', () => {
  it('holds an expired case until its authorisation is exported, then purges it', async () => {
    const { caseId, session } = await liveCase();
    await purge.discharge(clinicId, staffId, caseId);
    expect(await purge.purgeExpired()).toMatchObject({ purged: 0 });

    clock = new Date(clock.getTime() + 240 * 60_000);
    // A6: access ends at expiry even if the data is still held.
    expect(await companion.resolveSession(session)).toBeNull();
    const held = await purge.purgeExpired();
    expect(held.heldForExport).toBeGreaterThanOrEqual(1);
    const still = await db.query('SELECT 1 FROM patient_case WHERE id = $1', [caseId]);
    expect(still.rowCount).toBe(1);

    const exp = await purge.prepareExport(clinicId, staffId, caseId);
    const payload = JSON.parse(exp.payload) as { authorizations: unknown[] };
    expect(payload.authorizations).toEqual([
      expect.objectContaining({ grantedBy: 'Paciente Inés', textVersion: 'v0.1', revokedAt: null }),
    ]);
    // Prepared but not confirmed: still held (a lost response cannot cause a purge).
    await purge.purgeExpired();
    expect((await db.query('SELECT 1 FROM patient_case WHERE id = $1', [caseId])).rowCount).toBe(1);
    await purge.confirmReceipt(clinicId, staffId, exp.exportId, exp.sha256);

    const before = await purge.purgeExpired();
    expect(before.purged).toBeGreaterThanOrEqual(1);

    for (const t of TABLES.filter(
      (x) => !['companion_access', 'notification_attempt'].includes(x),
    )) {
      const col = t === 'patient_case' ? 'id' : 'case_id';
      const r = await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${t} WHERE ${col} = $1`,
        [caseId],
      );
      expect(r.rows[0]!.n, t).toBe(0);
    }
    const dump = await dumpAll();
    for (const leftover of [caseId, 'Inés', 'Paciente Inés', '+34600000301']) {
      expect(dump).not.toContain(leftover);
    }
    const trail = await db.query<{ event_type: string }>(
      'SELECT event_type FROM audit_event WHERE case_pseudo = $1 ORDER BY id',
      [audit.pseudonym(caseId)],
    );
    expect(trail.rows.map((r) => r.event_type)).toEqual(
      expect.arrayContaining(['case.created', 'case.discharged', 'case.purged']),
    );
    // Minimum evidence survives the purge: which export was declared received, and
    // its digest, so the clinic's stored copy can still be matched: no direct personal fields; derived evidence linked to the pseudonymised case, retention pending the DPO.
    const evidence = await db.query<{ event_type: string; details: Record<string, string> }>(
      `SELECT event_type, details FROM audit_event
        WHERE case_pseudo = $1 AND event_type LIKE 'authorization.export%' ORDER BY id`,
      [audit.pseudonym(caseId)],
    );
    const proof = { export_id: exp.exportId, sha256: exp.sha256 };
    expect(evidence.rows).toEqual([
      { event_type: 'authorization.export_prepared', details: proof },
      { event_type: 'authorization.export_received', details: proof },
    ]);
  });

  it('never purges an open case', async () => {
    const { caseId } = await liveCase();
    await purge.purgeExpired();
    const r = await db.query('SELECT 1 FROM patient_case WHERE id = $1', [caseId]);
    expect(r.rowCount).toBe(1);
  });
});

describe('authorisation hand-over before purge (F-10)', () => {
  async function expiredCase(): Promise<string> {
    const { caseId } = await liveCase();
    await purge.discharge(clinicId, staffId, caseId);
    clock = new Date(clock.getTime() + 241 * 60_000);
    return caseId;
  }
  const exists = async (caseId: string) =>
    (await db.query('SELECT 1 FROM patient_case WHERE id = $1', [caseId])).rowCount === 1;

  it('only allowed roles of the same clinic can export, and every export is audited', async () => {
    const caseId = await expiredCase();
    await expectDomain(purge.prepareExport(clinicId, deskId, caseId), 'forbidden');
    await expectDomain(purge.prepareExport(clinicId, other.staffId, caseId), 'forbidden');
    const exp = await purge.prepareExport(clinicId, staffId, caseId);
    await expectDomain(
      purge.confirmReceipt(clinicId, deskId, exp.exportId, exp.sha256),
      'forbidden',
    );
    await expectDomain(
      purge.confirmReceipt(other.clinicId, other.staffId, exp.exportId, exp.sha256),
      'not_found',
    );
    const trail = await db.query<{ event_type: string; actor_pseudo: string }>(
      `SELECT event_type, actor_pseudo FROM audit_event WHERE case_pseudo = $1 AND event_type LIKE 'authorization.export%'`,
      [audit.pseudonym(caseId)],
    );
    expect(trail.rows).toEqual([
      { event_type: 'authorization.export_prepared', actor_pseudo: audit.pseudonym(staffId) },
    ]);
  });

  it('a wrong or garbled hash does not confirm receipt and is audited; retries work', async () => {
    const caseId = await expiredCase();
    const first = await purge.prepareExport(clinicId, staffId, caseId);
    await expectDomain(
      purge.confirmReceipt(clinicId, staffId, first.exportId, 'f'.repeat(64)),
      'invalid_input',
    );
    await expectDomain(
      purge.confirmReceipt(clinicId, staffId, first.exportId, 'not-hex'),
      'invalid_input',
    );
    await purge.purgeExpired();
    expect(await exists(caseId)).toBe(true);
    const rejected = await db.query(
      `SELECT count(*)::int AS n FROM audit_event WHERE case_pseudo = $1 AND event_type = 'authorization.export_rejected'`,
      [audit.pseudonym(caseId)],
    );
    expect(rejected.rows[0]).toEqual({ n: 2 });

    await expectDomain(
      purge.confirmReceipt(clinicId, staffId, 'not-a-uuid', first.sha256),
      'not_found',
    );

    // Retry: a second export, confirmed correctly (twice is harmless).
    const retry = await purge.prepareExport(clinicId, staffId, caseId);
    expect(retry.exportId).not.toBe(first.exportId);
    await purge.confirmReceipt(clinicId, staffId, retry.exportId, retry.sha256);
    await purge.confirmReceipt(clinicId, staffId, retry.exportId, retry.sha256);
    // Once received, a repeat with a wrong digest is still rejected (and audited).
    await expectDomain(
      purge.confirmReceipt(clinicId, staffId, retry.exportId, 'f'.repeat(64)),
      'invalid_input',
    );
    await purge.purgeExpired();
    expect(await exists(caseId)).toBe(false);
  });

  it('an export made before the authorisation changed does not allow purge', async () => {
    const { caseId } = await liveCase();
    const stale = await purge.prepareExport(clinicId, staffId, caseId);
    await purge.confirmReceipt(clinicId, staffId, stale.exportId, stale.sha256);
    clock = new Date(clock.getTime() + 1000);
    await cases.revokeAuthorization(clinicId, staffId, caseId);
    await purge.discharge(clinicId, staffId, caseId);
    clock = new Date(clock.getTime() + 241 * 60_000);
    await purge.purgeExpired();
    expect(await exists(caseId)).toBe(true);
    const fresh = await purge.prepareExport(clinicId, staffId, caseId);
    const parsed = JSON.parse(fresh.payload) as { authorizations: { revokedAt: string | null }[] };
    expect(parsed.authorizations[0]?.revokedAt).toMatch(/^\d{4}-/);
    await purge.confirmReceipt(clinicId, staffId, fresh.exportId, fresh.sha256);
    await purge.purgeExpired();
    expect(await exists(caseId)).toBe(false);
  });

  it('a case without any authorisation is never purged and cannot be exported', async () => {
    const caseId = await expiredCase();
    await db.query('DELETE FROM patient_authorization WHERE case_id = $1', [caseId]);
    await expectDomain(purge.prepareExport(clinicId, staffId, caseId), 'conflict');
    const report = await purge.purgeExpired();
    expect(report.heldForExport).toBeGreaterThanOrEqual(1);
    expect(await exists(caseId)).toBe(true);
  });

  it('the database rejects any clinic TTL above 4 h, so discharge can never extend access', async () => {
    await expect(
      db.query('UPDATE clinic SET access_ttl_minutes = 241 WHERE id = $1', [clinicId]),
    ).rejects.toThrow(/check/);
  });
});
