import { afterAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { testDb, testKey } from './helpers.js';

const db = testDb();
afterAll(() => db.end());
const audit = new AuditLog(testKey());
const caseId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('AuditLog', () => {
  it('stores pseudonyms, never raw ids', async () => {
    await audit.record(db, {
      type: 'status.sent',
      caseId,
      actorId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      details: { kind: 'info', count: 1 },
    });
    const r = await db.query(
      `SELECT * FROM audit_event WHERE event_type = 'status.sent' ORDER BY id DESC LIMIT 1`,
    );
    const row = JSON.stringify(r.rows[0]);
    expect(row).not.toContain(caseId);
    expect(r.rows[0].case_pseudo).toBe(audit.pseudonym(caseId));
    expect(r.rows[0].case_pseudo).toMatch(/^[0-9a-f]{32}$/);
  });

  it('records events without optional fields', async () => {
    await audit.record(db, { type: 'case.purged' });
    const r = await db.query(
      `SELECT actor_pseudo, case_pseudo, details FROM audit_event WHERE event_type = 'case.purged'`,
    );
    expect(r.rows.at(-1)).toEqual({ actor_pseudo: null, case_pseudo: null, details: {} });
  });

  it('pseudonyms differ between keys (no cross-system linking)', () => {
    expect(new AuditLog(testKey()).pseudonym(caseId)).not.toBe(audit.pseudonym(caseId));
  });

  it('rejects detail keys outside the allow-list', async () => {
    await expect(
      audit.record(db, { type: 'contact.added', details: { phone: '600' } }),
    ).rejects.toThrow(/not allowed/);
  });

  it('rejects free text in detail values', async () => {
    await expect(
      audit.record(db, { type: 'contact.added', details: { reason: 'María llamó al +34 600' } }),
    ).rejects.toThrow(/free text/);
  });

  it('accepts export evidence only in its exact format', async () => {
    const ok = { export_id: '0b7e3c1a-5d2f-4e8b-9a61-3f2c7d9e1b40', sha256: 'a'.repeat(64) };
    await audit.record(db, { type: 'authorization.export_received', details: ok });
    for (const bad of [
      { export_id: 7 },
      { export_id: true },
      { sha256: 7 },
      { sha256: false },
      { export_id: 'Paciente Inés' },
      { export_id: '0B7E3C1A-5D2F-4E8B-9A61-3F2C7D9E1B40' },
      { sha256: 'a'.repeat(63) },
      { sha256: 'María '.repeat(11) },
    ]) {
      await expect(
        audit.record(db, { type: 'authorization.export_received', details: bad }),
      ).rejects.toThrow(/free text|must be a string/);
    }
  });

  it('requires a 32-byte key', () => {
    expect(() => new AuditLog(Buffer.alloc(8))).toThrow(/32 bytes/);
  });
});
