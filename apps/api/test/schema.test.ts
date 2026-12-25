import { afterAll, describe, expect, it } from 'vitest';
import { migrateDownOne, migrateUp } from '../src/db/migrate.js';
import { withTransaction } from '../src/db/pool.js';
import { seedClinic, testDb } from './helpers.js';

const db = testDb();
afterAll(() => db.end());

async function newCase(clinicId: string, staffId: string, code: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO patient_case (clinic_id, public_code, first_name_enc, last_initial_enc, created_by)
     VALUES ($1, $2, '\\x00', '\\x00', $3) RETURNING id`,
    [clinicId, code, staffId],
  );
  return r.rows[0]!.id;
}

const addContact = (caseId: string, role: 'primary' | 'secondary') =>
  db.query(`INSERT INTO contact (case_id, role, phone_enc) VALUES ($1, $2, '\\x00')`, [
    caseId,
    role,
  ]);

describe('migrations', () => {
  it('are reversible and idempotent', async () => {
    expect(await migrateUp(db)).toEqual([]);
    const all = [
      '0001_initial_model',
      '0002_status_event_order',
      '0003_claim_flow',
      '0004_authorization_export',
      '0005_staff_session',
      '0006_hito_b_avisos',
      '0007_bell_pending_index',
      '0008_staff_credentials',
      '0009_station',
      '0010_contact_invitation',
      '0011_device_proof',
      '0012_status_options',
      '0013_status_note',
    ];
    for (const v of [...all].reverse()) expect(await migrateDownOne(db)).toBe(v);
    expect(await migrateDownOne(db)).toBeNull();
    expect(await migrateUp(db)).toEqual(all);
  });
});

describe('data model rules', () => {
  it('allows 1 primary + 2 secondary contacts and no more (D-017)', async () => {
    const { clinicId, staffId } = await seedClinic(db);
    const c = await newCase(clinicId, staffId, 'AB2C');
    await addContact(c, 'primary');
    await expect(addContact(c, 'primary')).rejects.toThrow(/contact_one_primary/);
    await addContact(c, 'secondary');
    await addContact(c, 'secondary');
    await expect(addContact(c, 'secondary')).rejects.toThrow(/contact limit/);
  });

  it('clinic cannot extend access beyond 4 h after discharge (D-014)', async () => {
    await expect(
      db.query(
        `INSERT INTO clinic (name, unit_name, contact_phone, access_ttl_minutes) VALUES ('x','y','z', 241)`,
      ),
    ).rejects.toThrow(/check/);
  });

  it('WhatsApp is off by default for every clinic (RT-13)', async () => {
    const { clinicId } = await seedClinic(db);
    const r = await db.query('SELECT whatsapp_enabled, bell_enabled FROM clinic WHERE id = $1', [
      clinicId,
    ]);
    expect(r.rows[0]).toEqual({ whatsapp_enabled: false, bell_enabled: false });
  });

  it('public case codes use the unambiguous alphabet', async () => {
    const { clinicId, staffId } = await seedClinic(db);
    await expect(newCase(clinicId, staffId, 'AB0C')).rejects.toThrow(/check/);
    await expect(newCase(clinicId, staffId, 'ab2c')).rejects.toThrow(/check/);
  });

  it('only one active patient authorisation per case', async () => {
    const { clinicId, staffId } = await seedClinic(db);
    const c = await newCase(clinicId, staffId, 'XY23');
    const grant = () =>
      db.query(
        `INSERT INTO patient_authorization (case_id, granted_by_enc, text_version) VALUES ($1, '\\x00', 'v0')`,
        [c],
      );
    await grant();
    await expect(grant()).rejects.toThrow(/patient_authorization_one_active/);
  });

  it('deleting a case removes its key and personal rows (purge cascade)', async () => {
    const { clinicId, staffId } = await seedClinic(db);
    const c = await newCase(clinicId, staffId, 'PQ45');
    await db.query(
      `INSERT INTO case_key (case_id, key_version, wrapped_key) VALUES ($1, 1, '\\x00')`,
      [c],
    );
    await addContact(c, 'primary');
    await db.query('DELETE FROM patient_case WHERE id = $1', [c]);
    for (const t of ['case_key', 'contact']) {
      const r = await db.query(`SELECT count(*)::int AS n FROM ${t} WHERE case_id = $1`, [c]);
      expect(r.rows[0]).toEqual({ n: 0 });
    }
  });

  it('the audit log is append-only', async () => {
    await db.query(`INSERT INTO audit_event (event_type) VALUES ('case.created')`);
    await expect(
      db.query('UPDATE audit_event SET event_type = $1', ['case.purged']),
    ).rejects.toThrow(/append-only/);
    await expect(db.query('DELETE FROM audit_event')).rejects.toThrow(/append-only/);
    await expect(db.query('TRUNCATE audit_event')).rejects.toThrow(/append-only/);
  });

  it('transactions roll back on error', async () => {
    const before = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM clinic');
    await expect(
      withTransaction(db, async (tx) => {
        await tx.query(`INSERT INTO clinic (name, unit_name, contact_phone) VALUES ('a','b','c')`);
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    const after = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM clinic');
    expect(after.rows[0]!.n).toBe(before.rows[0]!.n);
  });
});
