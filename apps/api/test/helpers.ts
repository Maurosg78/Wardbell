import { randomBytes } from 'node:crypto';
import { createPool, type Db } from '../src/db/pool.js';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://wardbell:wardbell_dev_only@localhost:5432/wardbell_test';

export function testDb(): Db {
  return createPool(TEST_DATABASE_URL);
}

export const testKey = (): Buffer => randomBytes(32);

/** Inserts an invented clinic and staff user; returns their ids. */
export async function seedClinic(db: Db): Promise<{ clinicId: string; staffId: string }> {
  const c = await db.query<{ id: string }>(
    `INSERT INTO clinic (name, unit_name, contact_phone)
     VALUES ('Clínica Ficticia', 'CMA', '+34 600 000 000') RETURNING id`,
  );
  const clinicId = c.rows[0]!.id;
  const s = await db.query<{ id: string }>(
    `INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1, 'admission', 'Ana Prueba')
     RETURNING id`,
    [clinicId],
  );
  return { clinicId, staffId: s.rows[0]!.id };
}

/** For tests of behaviour other than proof of possession (those use fake device keys). */
export const NO_PROOF = { requireProof: false } as const;
