import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AuditLog } from '../audit/audit.js';
import { encryptField, decryptField, type KeyService } from '../crypto/key-service.js';
import { newShortCode } from '../crypto/tokens.js';
import { withTransaction, type Db, type Tx } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';
import { neutralMessage, type Language, type Notifier } from '../notify/notifier.js';

/**
 * Case rules for the technical base of milestone 1 (DEVELOPMENT_PLAN §7).
 * WHO creates a case and WHEN authorisation is asked is the Admission flow of
 * milestone A and is not decided here: callers pass an already-authenticated
 * staff id.
 */

const phone = z.string().regex(/^\+[1-9]\d{7,14}$/, 'E.164 phone expected');
const language = z.enum(['es', 'en']);
/** A person's name as typed by the patient or Admission: letters, spaces, hyphens, apostrophes. */
const personName = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[\p{L}][\p{L}' .-]*$/u, 'letters only');

export const CreateCaseInput = z
  .object({
    clinicId: z.uuid(),
    staffId: z.uuid(),
    firstName: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[\p{L}][\p{L}' -]*$/u, 'letters only'),
    lastInitial: z
      .string()
      .trim()
      .regex(/^\p{Lu}$/u, 'one capital letter'),
    authorization: z.object({
      grantedBy: z.string().trim().min(1).max(80),
      textVersion: z.string().regex(/^[a-z0-9.-]{1,20}$/),
      /** 'tablet': the patient pressed "Autorizo" on the clinic tablet (ADR 0010). */
      channel: z.enum(['tablet', 'link', 'staff_recorded']).default('staff_recorded'),
    }),
    contacts: z
      .array(
        z.object({
          phone,
          role: z.enum(['primary', 'secondary']),
          language,
          /** Who the patient authorises. Optional only for callers that predate ADR 0010. */
          name: personName.optional(),
          /** The name this person knows the patient by (shown to them, editable). */
          knownAs: personName.optional(),
        }),
      )
      .min(1)
      .max(3)
      .refine((cs) => cs.filter((c) => c.role === 'primary').length === 1, 'exactly one primary')
      .refine((cs) => new Set(cs.map((c) => c.phone)).size === cs.length, 'duplicate phone'),
  })
  .refine((v) => v.authorization.channel === 'staff_recorded' || v.contacts.every((c) => c.name), {
    error: 'every authorised contact needs a name',
    path: ['contacts'],
  });
export type CreateCaseInput = z.input<typeof CreateCaseInput>;

export const NOTE_MAX = 80;

export const SendStatusInput = z.object({
  clinicId: z.uuid(),
  staffId: z.uuid(),
  caseId: z.uuid(),
  catalogStatusId: z.uuid(),
  placeOptionId: z.uuid().optional(),
  delayOptionId: z.uuid().optional(),
  // D-036: optional short text for the companion page. Not clinical; never in the SMS.
  note: z.string().trim().max(NOTE_MAX).optional(),
});
export type SendStatusInput = z.input<typeof SendStatusInput>;

export const UNDO_WINDOW_MS = 5_000; // F-06 (P)

export type CaseServiceDeps = {
  db: Db;
  keys: KeyService;
  audit: AuditLog;
  notifier: Notifier;
  publicBaseUrl: string;
  now?: () => Date;
};

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success)
    throw new DomainError('invalid_input', r.error.issues.map((i) => i.path.join('.')).join(','));
  return r.data;
}

export class CaseService {
  readonly #d: CaseServiceDeps;
  constructor(deps: CaseServiceDeps) {
    this.#d = deps;
  }

  #now(): Date {
    return this.#d.now?.() ?? new Date();
  }

  /** Loads and unwraps the data key of a case, scoped to its clinic (RT-11). */
  async caseKey(q: Tx | Db, clinicId: string, caseId: string): Promise<Buffer> {
    const r = await q.query<{ key_version: number; wrapped_key: Buffer }>(
      `SELECT k.key_version, k.wrapped_key FROM case_key k
         JOIN patient_case c ON c.id = k.case_id
        WHERE k.case_id = $1 AND c.clinic_id = $2`,
      [caseId, clinicId],
    );
    const row = r.rows[0];
    if (!row) throw new DomainError('not_found');
    return this.#d.keys.unwrapCaseKey(clinicId, caseId, row.key_version, row.wrapped_key);
  }

  async createCase(raw: CreateCaseInput): Promise<{
    caseId: string;
    publicCode: string;
    contacts: { contactId: string; role: 'primary' | 'secondary' }[];
  }> {
    const input = parse(CreateCaseInput, raw);
    return withTransaction(this.#d.db, async (tx) => {
      await this.#assertStaff(tx, input.clinicId, input.staffId);
      const caseId = randomUUID();
      const { dataKey, wrappedKey } = this.#d.keys.newCaseKey(input.clinicId, caseId);
      const publicCode = await this.#freePublicCode(tx, input.clinicId);
      await tx.query(
        `INSERT INTO patient_case (id, clinic_id, public_code, first_name_enc, last_initial_enc, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          caseId,
          input.clinicId,
          publicCode,
          encryptField(dataKey, caseId, 'first_name', input.firstName),
          encryptField(dataKey, caseId, 'last_initial', input.lastInitial),
          input.staffId,
        ],
      );
      await tx.query(
        `INSERT INTO case_key (case_id, key_version, wrapped_key) VALUES ($1, $2, $3)`,
        [caseId, this.#d.keys.keyVersion, wrappedKey],
      );
      // F-01: nothing is sent and no QR exists without a recorded authorisation.
      await tx.query(
        `INSERT INTO patient_authorization (case_id, granted_by_enc, text_version, granted_at, channel, attended_by)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          caseId,
          encryptField(dataKey, caseId, 'granted_by', input.authorization.grantedBy),
          input.authorization.textVersion,
          this.#now(),
          input.authorization.channel,
          input.staffId,
        ],
      );
      const contacts: { contactId: string; role: 'primary' | 'secondary' }[] = [];
      for (const c of input.contacts) {
        const ins = await tx.query<{ id: string }>(
          `INSERT INTO contact (case_id, role, phone_enc, language, name_enc, known_as_enc)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [
            caseId,
            c.role,
            encryptField(dataKey, caseId, 'phone', c.phone),
            c.language,
            c.name ? encryptField(dataKey, caseId, 'contact_name', c.name) : null,
            c.knownAs ? encryptField(dataKey, caseId, 'known_as', c.knownAs) : null,
          ],
        );
        const contactId = ins.rows[0]?.id;
        if (!contactId) throw new Error('contact insert returned no id');
        contacts.push({ contactId, role: c.role });
      }
      const base = { clinicId: input.clinicId, actorId: input.staffId, caseId };
      await this.#d.audit.record(tx, { ...base, type: 'case.created' });
      await this.#d.audit.record(tx, { ...base, type: 'authorization.granted' });
      await this.#d.audit.record(tx, {
        ...base,
        type: 'contact.added',
        details: { count: input.contacts.length },
      });
      return { caseId, publicCode, contacts };
    });
  }

  /** F-01 / A4: revoking cuts every contact's access at once. */
  async revokeAuthorization(clinicId: string, staffId: string, caseId: string): Promise<void> {
    await withTransaction(this.#d.db, async (tx) => {
      await this.#assertStaff(tx, clinicId, staffId);
      const r = await tx.query(
        `UPDATE patient_authorization a SET revoked_at = $3
           FROM patient_case c
          WHERE a.case_id = c.id AND c.id = $1 AND c.clinic_id = $2 AND a.revoked_at IS NULL`,
        [caseId, clinicId, this.#now()],
      );
      if (r.rowCount !== 1) throw new DomainError('not_found');
      await tx.query(
        `UPDATE companion_access SET revoked_at = $2
          WHERE revoked_at IS NULL AND contact_id IN (SELECT id FROM contact WHERE case_id = $1)`,
        [caseId, this.#now()],
      );
      await this.#d.audit.record(tx, {
        clinicId,
        actorId: staffId,
        caseId,
        type: 'authorization.revoked',
      });
    });
  }

  /** A3: removing a contact cuts its access at once. */
  async removeContact(clinicId: string, staffId: string, contactId: string): Promise<void> {
    await withTransaction(this.#d.db, async (tx) => {
      await this.#assertStaff(tx, clinicId, staffId);
      const r = await tx.query<{ case_id: string; role: string }>(
        `UPDATE contact ct SET removed_at = $3
           FROM patient_case c
          WHERE ct.case_id = c.id AND ct.id = $1 AND c.clinic_id = $2 AND ct.removed_at IS NULL
        RETURNING ct.case_id, ct.role`,
        [contactId, clinicId, this.#now()],
      );
      const row = r.rows[0];
      if (!row) throw new DomainError('not_found');
      await tx.query(
        `UPDATE companion_access SET revoked_at = $2 WHERE contact_id = $1 AND revoked_at IS NULL`,
        [contactId, this.#now()],
      );
      await this.#d.audit.record(tx, {
        clinicId,
        actorId: staffId,
        caseId: row.case_id,
        type: 'contact.removed',
        details: { role: row.role },
      });
    });
  }

  /**
   * F-06: send a catalogue status. There is no free-text path (D-009): only
   * ids of the clinic's own active catalogue and closed-list options.
   */
  async sendStatus(raw: SendStatusInput): Promise<{ eventId: string }> {
    const input = parse(SendStatusInput, raw);
    const result = await withTransaction(this.#d.db, async (tx) => {
      await this.#assertStaff(tx, input.clinicId, input.staffId);
      await this.#assertSendable(tx, input.clinicId, input.caseId);
      const st = await tx.query<{
        kind: string;
        place_policy: 'none' | 'listed' | 'any';
        delay_policy: 'none' | 'any';
      }>(
        `SELECT kind, place_policy, delay_policy FROM catalog_status
          WHERE id = $1 AND clinic_id = $2 AND active`,
        [input.catalogStatusId, input.clinicId],
      );
      const status = st.rows[0];
      if (!status) throw new DomainError('invalid_input', 'catalogStatusId');
      const kind = status.kind;
      await this.#assertOption(tx, input.clinicId, 'place', input.placeOptionId);
      await this.#assertOption(tx, input.clinicId, 'delay', input.delayOptionId);
      // The status decides which places and delays go with it (D-035).
      if (input.placeOptionId !== undefined) {
        if (status.place_policy === 'none') throw new DomainError('invalid_input', 'placeOptionId');
        if (status.place_policy === 'listed') {
          const ok = await tx.query(
            'SELECT 1 FROM status_place WHERE status_id = $1 AND place_option_id = $2',
            [input.catalogStatusId, input.placeOptionId],
          );
          if (ok.rowCount !== 1) throw new DomainError('invalid_input', 'placeOptionId');
        }
      }
      if (input.delayOptionId !== undefined && status.delay_policy === 'none') {
        throw new DomainError('invalid_input', 'delayOptionId');
      }
      const note = input.note ? input.note : undefined;
      const noteEnc = note
        ? encryptField(
            await this.caseKey(tx, input.clinicId, input.caseId),
            input.caseId,
            'status_note',
            note,
          )
        : null;
      const ev = await tx.query<{ id: string }>(
        `INSERT INTO status_event (case_id, catalog_status_id, place_option_id, delay_option_id, author_id, created_at, note_enc)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [
          input.caseId,
          input.catalogStatusId,
          input.placeOptionId ?? null,
          input.delayOptionId ?? null,
          input.staffId,
          this.#now(),
          noteEnc,
        ],
      );
      await this.#d.audit.record(tx, {
        clinicId: input.clinicId,
        actorId: input.staffId,
        caseId: input.caseId,
        type: 'status.sent',
        details: { kind },
      });
      const eventId = ev.rows[0]?.id;
      if (!eventId) throw new Error('status_event insert returned no id');
      return { eventId };
    });
    await this.#notifyContacts(input.clinicId, input.caseId);
    return result;
  }

  /** F-06: undo within the window, by the same clinic. */
  async undoStatus(clinicId: string, staffId: string, eventId: string): Promise<void> {
    await withTransaction(this.#d.db, async (tx) => {
      await this.#assertStaff(tx, clinicId, staffId);
      const r = await tx.query<{ case_id: string; created_at: Date }>(
        `SELECT e.case_id, e.created_at FROM status_event e JOIN patient_case c ON c.id = e.case_id
          WHERE e.id = $1 AND c.clinic_id = $2 AND e.undone_at IS NULL FOR UPDATE OF e`,
        [eventId, clinicId],
      );
      const row = r.rows[0];
      if (!row) throw new DomainError('not_found');
      if (this.#now().getTime() - row.created_at.getTime() > UNDO_WINDOW_MS) {
        throw new DomainError('undo_window_closed');
      }
      await tx.query('UPDATE status_event SET undone_at = $2 WHERE id = $1', [
        eventId,
        this.#now(),
      ]);
      await this.#d.audit.record(tx, {
        clinicId,
        actorId: staffId,
        caseId: row.case_id,
        type: 'status.undone',
      });
      // Hito B / D-005: if this status had answered a Bell request, the answer no
      // longer exists for the companion, so the request is open again.
      const reopened = await tx.query(
        `UPDATE bell_request b SET answered_at = NULL, answered_by = NULL, answer_event_id = NULL
          WHERE b.answer_event_id = $1
            AND NOT EXISTS (SELECT 1 FROM bell_request o
                             WHERE o.case_id = b.case_id AND o.answered_at IS NULL)`,
        [eventId],
      );
      if (reopened.rowCount === 1) {
        await this.#d.audit.record(tx, {
          clinicId,
          actorId: staffId,
          caseId: row.case_id,
          type: 'bell.reopened',
        });
      }
    });
  }

  async #notifyContacts(clinicId: string, caseId: string): Promise<void> {
    const r = await this.#d.db.query<{ id: string; phone_enc: Buffer; language: Language }>(
      `SELECT ct.id, ct.phone_enc, ct.language FROM contact ct
        WHERE ct.case_id = $1 AND ct.removed_at IS NULL AND ct.companion_consent_at IS NOT NULL`,
      [caseId],
    );
    if (r.rows.length === 0) return;
    const key = await this.caseKey(this.#d.db, clinicId, caseId);
    for (const c of r.rows) {
      const to = decryptField(key, caseId, 'phone', c.phone_enc);
      let result: 'sent' | 'failed' = 'sent';
      let providerRef: string | null = null;
      try {
        providerRef = (
          await this.#d.notifier.send(neutralMessage(to, c.language, this.#d.publicBaseUrl))
        ).providerRef;
      } catch {
        result = 'failed';
      }
      await this.#d.db.query(
        `INSERT INTO notification_attempt (contact_id, channel, provider_ref, result) VALUES ($1, $2, $3, $4)`,
        [c.id, this.#d.notifier.channel, providerRef, result],
      );
      await this.#d.audit.record(this.#d.db, {
        clinicId,
        caseId,
        type: 'notification.sent',
        details: { channel: this.#d.notifier.channel, result },
      });
    }
  }

  async #assertStaff(tx: Tx, clinicId: string, staffId: string): Promise<void> {
    const r = await tx.query(
      'SELECT 1 FROM staff_user WHERE id = $1 AND clinic_id = $2 AND active',
      [staffId, clinicId],
    );
    if (r.rowCount !== 1) throw new DomainError('forbidden');
  }

  async #assertSendable(tx: Tx, clinicId: string, caseId: string): Promise<void> {
    const r = await tx.query<{ state: string; authorized: boolean }>(
      `SELECT c.state,
              EXISTS (SELECT 1 FROM patient_authorization a WHERE a.case_id = c.id AND a.revoked_at IS NULL) AS authorized
         FROM patient_case c WHERE c.id = $1 AND c.clinic_id = $2 FOR UPDATE`,
      [caseId, clinicId],
    );
    const row = r.rows[0];
    if (!row) throw new DomainError('not_found');
    if (!row.authorized) throw new DomainError('no_authorization');
    if (row.state !== 'open') throw new DomainError('conflict', 'case not open');
  }

  async #assertOption(
    tx: Tx,
    clinicId: string,
    variable: 'place' | 'delay',
    id: string | undefined,
  ) {
    if (id === undefined) return;
    const r = await tx.query(
      'SELECT 1 FROM variable_option WHERE id = $1 AND clinic_id = $2 AND variable = $3 AND active',
      [id, clinicId, variable],
    );
    if (r.rowCount !== 1) throw new DomainError('invalid_input', `${variable}OptionId`);
  }

  async #freePublicCode(tx: Tx, clinicId: string): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const code = newShortCode(4);
      const r = await tx.query(
        'SELECT 1 FROM patient_case WHERE clinic_id = $1 AND public_code = $2',
        [clinicId, code],
      );
      if (r.rowCount === 0) return code;
    }
    throw new DomainError('conflict', 'no free public code');
  }
}
