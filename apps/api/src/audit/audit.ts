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
  | 'access.granted'
  | 'access.revoked'
  | 'device.revoked'
  | 'status.sent'
  | 'status.undone'
  | 'notification.sent';

const ALLOWED_DETAIL_KEYS = new Set([
  'role',
  'kind',
  'channel',
  'result',
  'reason',
  'count',
  'status_code',
]);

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
      if (!ALLOWED_DETAIL_KEYS.has(k)) throw new Error(`Audit detail key not allowed: ${k}`);
      if (typeof v === 'string' && !/^[a-z0-9_.-]{1,40}$/.test(v)) {
        throw new Error(`Audit detail value for ${k} must be a short code, not free text`);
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
