import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { CompanionService, type CompanionContext } from '../src/companion/companion-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

// D-036: a status may carry a short own text of at most 80 characters. It is encrypted with the
// case key, shown only in the companion timeline, and never travels in the SMS.
const db = testDb();
const keys = new LocalKeyService(testKey());
const notifier = new FakeNotifier();
const cases = new CaseService({
  db,
  keys,
  audit: new AuditLog(testKey()),
  notifier,
  publicBaseUrl: 'https://x.invalid',
});
const companion = new CompanionService(db, keys, () => new Date(), NO_PROOF);
let clinicId: string;
let staffId: string;
let statusId: string;

beforeAll(async () => {
  ({ clinicId, staffId } = await seedClinic(db));
  statusId = (
    await db.query<{ id: string }>(
      `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order, place_policy, delay_policy)
       VALUES ($1,'n_ok','info','Ok','Ok',1,'none','none') RETURNING id`,
      [clinicId],
    )
  ).rows[0]!.id;
});
afterAll(() => db.end());

async function newCase() {
  const c = await cases.createCase({
    clinicId,
    staffId,
    firstName: 'Lucía',
    lastInitial: 'G',
    authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    contacts: [{ phone: '+34600000951', role: 'primary', language: 'es' }],
  });
  const ctx: CompanionContext = {
    clinicId,
    caseId: c.caseId,
    contactId: c.contacts[0]!.contactId,
    role: 'primary',
    language: 'es',
  };
  return { caseId: c.caseId, ctx };
}

describe('optional note with a status (D-036)', () => {
  it('shows in the companion timeline, is stored encrypted and is not sent by SMS', async () => {
    const { caseId, ctx } = await newCase();
    const note = 'Hay café en la sala de espera';
    await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: statusId, note });
    await cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: statusId });
    const tl = await companion.timeline(ctx);
    expect(tl.entries.map((e) => e.note)).toEqual([note, null]);
    const raw = await db.query<{ note_enc: Buffer | null }>(
      'SELECT note_enc FROM status_event WHERE case_id = $1 ORDER BY created_at, seq',
      [caseId],
    );
    expect(raw.rows[0]!.note_enc!.toString('utf8')).not.toContain('café');
    expect(raw.rows[1]!.note_enc).toBeNull();
    expect(JSON.stringify(notifier.sent)).not.toContain('café');
  });

  it('accepts exactly 80 characters, refuses 81, and ignores a blank note', async () => {
    const { caseId, ctx } = await newCase();
    const send = (note: string) =>
      cases.sendStatus({ clinicId, staffId, caseId, catalogStatusId: statusId, note });
    await send('a'.repeat(80));
    await expect(send('a'.repeat(81))).rejects.toSatisfy(
      (e: { code?: string }) => e.code === 'invalid_input',
    );
    await send('   ');
    expect((await companion.timeline(ctx)).entries.map((e) => e.note?.length ?? null)).toEqual([
      80,
      null,
    ]);
  });
});
