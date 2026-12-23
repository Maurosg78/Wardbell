import type { AuditLog } from '../audit/audit.js';
import { hashToken, isWellFormedToken, newSecretToken } from '../crypto/tokens.js';
import { withTransaction, type Db } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';

/**
 * Credential of a nursing-station screen (ADR 0008, PROVISIONAL).
 *
 * A locked console has no staff session, so the number of pending Bells needs
 * a different way in. The station token is a bearer secret (stored hashed,
 * revocable) that opens exactly one read: how many Bells are pending in the
 * station's OWN clinic. No identifiers, no case, no patient data, no other
 * clinic. Like every cookie bearer it is accepted for the prototype only; the
 * device-key proof of possession is still pending.
 */
/** PROVISIONAL. The server enforces `tokenDays`; the cookie's Max-Age is only a courtesy to the browser. */
export const STATION_POLICY = Object.freeze({ pairingMinutes: 15, tokenDays: 90 });

export type StationDeps = { db: Db; audit: AuditLog; now?: () => Date };

export class StationService {
  readonly #d: StationDeps;
  readonly #now: () => Date;

  constructor(deps: StationDeps) {
    this.#d = deps;
    this.#now = deps.now ?? (() => new Date());
  }

  /** A clinic administrator registers a screen and receives a one-use code, shown once. */
  async issuePairing(
    clinicId: string,
    adminId: string,
    name: unknown,
  ): Promise<{ stationId: string; code: string; expiresAt: Date }> {
    if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > 60) {
      throw new DomainError('invalid_input');
    }
    return withTransaction(this.#d.db, async (tx) => {
      const admin = await tx.query(
        `SELECT 1 FROM staff_user WHERE id = $1 AND clinic_id = $2 AND active AND role = 'clinic_admin'`,
        [adminId, clinicId],
      );
      if (admin.rowCount !== 1) throw new DomainError('forbidden');
      const code = newSecretToken();
      const expiresAt = new Date(this.#now().getTime() + STATION_POLICY.pairingMinutes * 60_000);
      const r = await tx.query<{ id: string }>(
        `INSERT INTO station (clinic_id, name, pairing_hash, pairing_expires_at, created_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [clinicId, name.trim(), hashToken(code), expiresAt, adminId],
      );
      await this.#d.audit.record(tx, {
        clinicId,
        actorId: adminId,
        type: 'station.pairing_issued',
      });
      const created = r.rows[0];
      if (!created) throw new Error('station insert returned no row');
      return { stationId: created.id, code, expiresAt };
    });
  }

  /** The screen exchanges the code for its token, delivered once. Failures are indistinguishable. */
  async pair(code: unknown): Promise<{ token: string }> {
    if (!isWellFormedToken(code)) throw new DomainError('unauthenticated');
    return withTransaction(this.#d.db, async (tx) => {
      const now = this.#now();
      const r = await tx.query<{ id: string; clinic_id: string }>(
        `SELECT id, clinic_id FROM station
          WHERE pairing_hash = $1 AND revoked_at IS NULL AND pairing_expires_at > $2
            FOR UPDATE`,
        [hashToken(code), now],
      );
      const row = r.rows[0];
      if (!row) throw new DomainError('unauthenticated');
      const token = newSecretToken();
      await tx.query(
        `UPDATE station SET token_hash = $2, token_expires_at = $4, pairing_hash = NULL,
                pairing_expires_at = NULL, paired_at = $3 WHERE id = $1`,
        [
          row.id,
          hashToken(token),
          now,
          new Date(now.getTime() + STATION_POLICY.tokenDays * 86_400_000),
        ],
      );
      await this.#d.audit.record(tx, { clinicId: row.clinic_id, type: 'station.paired' });
      return { token };
    });
  }

  /**
   * The only thing a station may read: the number of unanswered Bells of its
   * own clinic. The clinic comes from the credential, never from the request.
   * Pure read: it writes nothing (a GET must not change state, ADR 0004).
   */
  async pendingBells(token: string | undefined): Promise<{ pending: number } | null> {
    if (!isWellFormedToken(token)) return null;
    const s = await this.#d.db.query<{ clinic_id: string }>(
      'SELECT clinic_id FROM station WHERE token_hash = $1 AND revoked_at IS NULL AND token_expires_at > $2',
      [hashToken(token), this.#now()],
    );
    const station = s.rows[0];
    if (!station) return null;
    const r = await this.#d.db.query<{ pending: string }>(
      `SELECT count(*) AS pending
         FROM bell_request b JOIN patient_case c ON c.id = b.case_id
        WHERE c.clinic_id = $1 AND b.answered_at IS NULL`,
      [station.clinic_id],
    );
    return { pending: Number(r.rows[0]?.pending ?? 0) };
  }

  /** A clinic administrator revokes a station of their own clinic. */
  async revoke(clinicId: string, adminId: string, stationId: string): Promise<void> {
    await withTransaction(this.#d.db, async (tx) => {
      const admin = await tx.query(
        `SELECT 1 FROM staff_user WHERE id = $1 AND clinic_id = $2 AND active AND role = 'clinic_admin'`,
        [adminId, clinicId],
      );
      if (admin.rowCount !== 1) throw new DomainError('forbidden');
      const r = await tx.query(
        `UPDATE station SET revoked_at = $3, token_hash = NULL, token_expires_at = NULL, pairing_hash = NULL, pairing_expires_at = NULL
          WHERE id = $1 AND clinic_id = $2 AND revoked_at IS NULL`,
        [stationId, clinicId, this.#now()],
      );
      if (r.rowCount !== 1) throw new DomainError('not_found');
      await this.#d.audit.record(tx, { clinicId, actorId: adminId, type: 'station.revoked' });
    });
  }
}
