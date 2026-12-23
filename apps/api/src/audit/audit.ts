import { createHmac } from 'node:crypto';
import type pg from 'pg';

/**
 * Pseudonymised, append-only audit trail (RT-10). Names, phones, statuses or any
 * free text must never reach `details`; only allow-listed keys with scalar values.
 */
export type AuditEventType =
  | 'case.created'
  | 'case.discharged'
  | 'case.purged'
  | 'authorization.granted'
  | 'authorization.revoked'
  | 'authorization.export_prepared'
  | 'authorization.export_received'
  | 'authorization.export_rejected'
  | 'contact.added'
  | 'contact.removed'
  | 'contact.promoted'
  | 'claim.issued'
  | 'claim.requested'
  | 'claim.approved'
  | 'claim.rejected'
  | 'claim.declined'
  | 'access.granted'
  | 'access.revoked'
  | 'device.revoked'
  | 'status.sent'
  | 'status.undone'
  | 'notification.sent'
  | 'bell.requested'
  | 'bell.answered'
  | 'bell.reopened'
  | 'staff.enrollment_issued'
  | 'staff.session_started'
  | 'staff.session_ended'
  | 'staff.session_rejected'
  | 'staff.activated'
  | 'staff.login_failed'
  | 'staff.locked'
  | 'staff.user_created'
  | 'station.pairing_issued'
  | 'station.paired'
  | 'station.revoked';

const SHORT_CODE = /^[a-z0-9_.-]{1,40}$/;

/**
 * Allow-listed detail keys and the only shape a string value may take for
 * each. `export_id` and `sha256` keep the minimum evidence that links a
 * receipt to its export after the purge deletes `authorization_export`
 * (F-10). Both are derived, pseudonymised evidence linked to `case_pseudo`:
 * a random identifier and the unkeyed SHA-256 of a payload that embeds it. They
 * hold no direct personal field, but they are not anonymous and must not be
 * described as impossible to use for inference. Their retention is left to the
 * clinic DPO.
 */
const DETAIL_FORMATS: ReadonlyMap<string, RegExp> = new Map([
  ['role', SHORT_CODE],
  ['kind', SHORT_CODE],
  ['channel', SHORT_CODE],
  ['result', SHORT_CODE],
  ['reason', SHORT_CODE],
  ['count', SHORT_CODE],
  ['status_code', SHORT_CODE],
  ['export_id', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/],
  ['sha256', /^[0-9a-f]{64}$/],
]);

/** Keys whose value must be a string of the exact format: numbers and booleans never pass. */
const STRING_ONLY: ReadonlySet<string> = new Set(['export_id', 'sha256']);

export type AuditDetails = Readonly<Record<string, string | number | boolean>>;

export type AuditInput = {
  type: AuditEventType;
  clinicId?: string;
  actorId?: string;
  caseId?: string;
  details?: AuditDetails;
};

type Queryable = Pick<pg.ClientBase, 'query'>;

export class AuditLog {
  readonly #key: Buffer;

  constructor(pseudonymKey: Buffer) {
    if (pseudonymKey.length !== 32) throw new Error('Pseudonym key must be 32 bytes');
    this.#key = Buffer.from(pseudonymKey);
  }

  pseudonym(id: string): string {
    return createHmac('sha256', this.#key).update(id).digest('hex').slice(0, 32);
  }

  async record(q: Queryable, e: AuditInput): Promise<void> {
    const details = e.details ?? {};
    for (const [k, v] of Object.entries(details)) {
      const format = DETAIL_FORMATS.get(k);
      if (!format) throw new Error(`Audit detail key not allowed: ${k}`);
      if (STRING_ONLY.has(k) && typeof v !== 'string') {
        throw new Error(`Audit detail value for ${k} must be a string`);
      }
      if (typeof v === 'string' && !format.test(v)) {
        throw new Error(`Audit detail value for ${k} does not match its format; no free text`);
      }
    }
    await q.query(
      `INSERT INTO audit_event (clinic_id, event_type, actor_pseudo, case_pseudo, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        e.clinicId ?? null,
        e.type,
        e.actorId ? this.pseudonym(e.actorId) : null,
        e.caseId ? this.pseudonym(e.caseId) : null,
        JSON.stringify(details),
      ],
    );
  }
}
