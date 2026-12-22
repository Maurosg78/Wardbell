import type { AuditLog } from '../audit/audit.js';
import { createHash, randomUUID } from 'node:crypto';
import { decryptField, type KeyService } from '../crypto/key-service.js';
import { withTransaction, type Db, type Tx } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';

/**
 * Discharge, expiry and purge (F-10, D-014, TECHNICAL_FRAMEWORK_ES §5.3).
 *
 * PROVISIONAL (ADR 0002): in this prototype the wrapped case key lives in the
 * same database, so destroying it protects the live database but NOT a backup
 * taken before the purge. The real design must destroy the case-specific key
 * irreversibly outside the backups, or accept that data stays recoverable until
 * backups expire (ADR 0002, R-18).
 */
export type AuthorizationRecord = Readonly<{
  grantedBy: string;
  textVersion: string;
  grantedAt: string;
  revokedAt: string | null;
}>;

export type PreparedExport = Readonly<{
  exportId: string;
  /** Canonical JSON the clinic must store. */
  payload: string;
  /** SHA-256 (hex) of `payload`; the clinic echoes it to confirm receipt. */
  sha256: string;
}>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Roles allowed to obtain patient authorisations (PROVISIONAL, pending the clinic DPO). */
export const EXPORT_ROLES: readonly string[] = Object.freeze(['clinic_admin', 'admission']);

export type PurgeReport = Readonly<{ purged: number; heldForExport: number }>;

export class PurgeService {
  readonly #db: Db;
  readonly #keys: KeyService;
  readonly #audit: AuditLog;
  readonly #now: () => Date;

  constructor(db: Db, keys: KeyService, audit: AuditLog, now: () => Date = () => new Date()) {
    this.#db = db;
    this.#keys = keys;
    this.#audit = audit;
    this.#now = now;
  }

  /** Marks the discharge; access then ends after the clinic's TTL (≤ 4 h, D-014). */
  async discharge(
    clinicId: string,
    staffId: string,
    caseId: string,
  ): Promise<{ accessExpiresAt: Date }> {
    return withTransaction(this.#db, async (tx) => {
      await this.#assertStaff(tx, clinicId, staffId);
      const now = this.#now();
      // Hito B / D-005: a Bell request stays visible until a nurse answers it with a
      // catalogue status, and a closed case cannot receive statuses. So the case is
      // not discharged while one is pending. PROVISIONAL rule, to confirm with clinics.
      // Lock the case row first: ring() takes the same lock, so the two serialise and
      // the check below sees any request committed before the case closes.
      await tx.query('SELECT 1 FROM patient_case WHERE id = $1 AND clinic_id = $2 FOR UPDATE', [
        caseId,
        clinicId,
      ]);
      const pending = await tx.query(
        'SELECT 1 FROM bell_request WHERE case_id = $1 AND answered_at IS NULL',
        [caseId],
      );
      if (pending.rowCount !== 0) throw new DomainError('conflict', 'bell pending');
      const r = await tx.query<{ access_expires_at: Date }>(
        `UPDATE patient_case c
            SET state = 'discharged', discharged_at = $3,
                access_expires_at = $3::timestamptz + make_interval(mins => cl.access_ttl_minutes)
           FROM clinic cl
          WHERE c.id = $1 AND c.clinic_id = $2 AND cl.id = c.clinic_id AND c.state = 'open'
        RETURNING c.access_expires_at`,
        [caseId, clinicId, now],
      );
      const row = r.rows[0];
      if (!row) throw new DomainError('not_found');
      await this.#audit.record(tx, { clinicId, actorId: staffId, caseId, type: 'case.discharged' });
      return { accessExpiresAt: row.access_expires_at };
    });
  }

  /**
   * Phase 1 of the hand-over (F-10): an authorised staff member obtains the
   * authorisation records. Nothing is considered delivered yet. The delivery
   * medium is pending the clinic DPO (TECHNICAL_FRAMEWORK_ES §9, question 5).
   */
  async prepareExport(clinicId: string, staffId: string, caseId: string): Promise<PreparedExport> {
    return withTransaction(this.#db, async (tx) => {
      await this.#assertStaff(tx, clinicId, staffId, EXPORT_ROLES);
      const k = await tx.query<{ key_version: number; wrapped_key: Buffer; public_code: string }>(
        `SELECT k.key_version, k.wrapped_key, c.public_code FROM case_key k
           JOIN patient_case c ON c.id = k.case_id WHERE c.id = $1 AND c.clinic_id = $2`,
        [caseId, clinicId],
      );
      const kr = k.rows[0];
      if (!kr) throw new DomainError('not_found');
      const key = this.#keys.unwrapCaseKey(clinicId, caseId, kr.key_version, kr.wrapped_key);
      const a = await tx.query<{
        granted_by_enc: Buffer;
        text_version: string;
        granted_at: Date;
        revoked_at: Date | null;
      }>(
        `SELECT granted_by_enc, text_version, granted_at, revoked_at
           FROM patient_authorization WHERE case_id = $1 ORDER BY granted_at, id`,
        [caseId],
      );
      if (a.rows.length === 0) throw new DomainError('conflict', 'no authorisation to export');
      const records: AuthorizationRecord[] = a.rows.map((r) => ({
        grantedBy: decryptField(key, caseId, 'granted_by', r.granted_by_enc),
        textVersion: r.text_version,
        grantedAt: r.granted_at.toISOString(),
        revokedAt: r.revoked_at?.toISOString() ?? null,
      }));
      const preparedAt = this.#now();
      const exportId = randomUUID();
      const payload = JSON.stringify({
        format: 'wardbell.authorization-export.v1',
        exportId,
        caseCode: kr.public_code,
        preparedAt: preparedAt.toISOString(),
        authorizations: records,
      });
      const digest = createHash('sha256').update(payload, 'utf8').digest();
      await tx.query(
        `INSERT INTO authorization_export (id, case_id, payload_hash, prepared_by, prepared_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [exportId, caseId, digest, staffId, preparedAt],
      );
      await this.#audit.record(tx, {
        clinicId,
        actorId: staffId,
        caseId,
        type: 'authorization.export_prepared',
        details: { export_id: exportId, sha256: digest.toString('hex') },
      });
      return Object.freeze({ exportId, payload, sha256: digest.toString('hex') });
    });
  }

  /**
   * Phase 2: an authenticated staff member of the clinic declares that the
   * clinic stored the exact payload, by echoing its SHA-256. This is a
   * declaration of receipt by that person, recorded in the audit trail; it does
   * not prove where or how the clinic keeps the file. The delivery channel and
   * the clinic's procedure remain pending the clinic DPO. Only after this
   * declaration can the case be purged.
   */
  async confirmReceipt(
    clinicId: string,
    staffId: string,
    exportId: string,
    sha256Hex: string,
  ): Promise<void> {
    type Mismatch = { caseId: string; exportId: string };
    const mismatch = await withTransaction(this.#db, async (tx): Promise<Mismatch | null> => {
      await this.#assertStaff(tx, clinicId, staffId, EXPORT_ROLES);
      if (!UUID.test(exportId)) throw new DomainError('not_found');
      const r = await tx.query<{
        id: string;
        case_id: string;
        payload_hash: Buffer;
        received_at: Date | null;
      }>(
        `SELECT e.id, e.case_id, e.payload_hash, e.received_at FROM authorization_export e
           JOIN patient_case c ON c.id = e.case_id
          WHERE e.id = $1 AND c.clinic_id = $2 FOR UPDATE OF e`,
        [exportId, clinicId],
      );
      const row = r.rows[0];
      if (!row) throw new DomainError('not_found');
      const given = /^[0-9a-f]{64}$/i.test(sha256Hex)
        ? Buffer.from(sha256Hex, 'hex')
        : Buffer.alloc(0);
      // A repeat is idempotent only with the right digest; a wrong one is always rejected.
      if (!given.equals(row.payload_hash)) return { caseId: row.case_id, exportId: row.id };
      if (row.received_at) return null;
      await tx.query(
        'UPDATE authorization_export SET received_at = $2, received_by = $3 WHERE id = $1',
        [row.id, this.#now(), staffId],
      );
      await this.#audit.record(tx, {
        clinicId,
        actorId: staffId,
        caseId: row.case_id,
        type: 'authorization.export_received',
        details: { export_id: row.id, sha256: row.payload_hash.toString('hex') },
      });
      return null;
    });
    if (mismatch) {
      await this.#audit.record(this.#db, {
        clinicId,
        actorId: staffId,
        caseId: mismatch.caseId,
        type: 'authorization.export_rejected',
        details: { reason: 'hash_mismatch', export_id: mismatch.exportId },
      });
      throw new DomainError('invalid_input', 'sha256');
    }
  }

  /**
   * Purges every expired case whose clinic confirmed receipt of an export made
   * after the last authorisation change. A case with no authorisation, or with
   * no confirmed export, keeps its data (access has already ended by time) and
   * is counted as held, so WardBell can chase the hand-over.
   */
  async purgeExpired(): Promise<PurgeReport> {
    const due = await this.#db.query<{ id: string; clinic_id: string; exported: boolean }>(
      `SELECT c.id, c.clinic_id,
              EXISTS (
                SELECT 1 FROM authorization_export e
                 WHERE e.case_id = c.id AND e.received_at IS NOT NULL
                   AND e.prepared_at >= (SELECT max(greatest(a.granted_at, coalesce(a.revoked_at, a.granted_at)))
                                           FROM patient_authorization a WHERE a.case_id = c.id)
              ) AS exported
         FROM patient_case c
        WHERE c.access_expires_at IS NOT NULL AND c.access_expires_at <= $1`,
      [this.#now()],
    );
    let purged = 0;
    let held = 0;
    for (const c of due.rows) {
      if (!c.exported) {
        held++;
        continue;
      }
      await withTransaction(this.#db, async (tx) => {
        // 1. Revoke every access and device. 2. Destroy the case key.
        // 3. Delete the case rows (cascade). 4. Record the purge.
        await tx.query(
          `UPDATE companion_access SET revoked_at = COALESCE(revoked_at, $2)
            WHERE contact_id IN (SELECT id FROM contact WHERE case_id = $1)`,
          [c.id, this.#now()],
        );
        await tx.query('DELETE FROM case_key WHERE case_id = $1', [c.id]);
        await tx.query('DELETE FROM patient_case WHERE id = $1', [c.id]);
        await this.#audit.record(tx, { clinicId: c.clinic_id, caseId: c.id, type: 'case.purged' });
      });
      purged++;
    }
    return Object.freeze({ purged, heldForExport: held });
  }

  async #assertStaff(
    tx: Tx,
    clinicId: string,
    staffId: string,
    roles?: readonly string[],
  ): Promise<void> {
    const r = await tx.query<{ role: string }>(
      'SELECT role FROM staff_user WHERE id = $1 AND clinic_id = $2 AND active',
      [staffId, clinicId],
    );
    const role = r.rows[0]?.role;
    if (!role || (roles && !roles.includes(role))) throw new DomainError('forbidden');
  }
}
