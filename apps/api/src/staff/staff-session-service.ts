import type { AuditLog } from '../audit/audit.js';
import { hashToken, isWellFormedToken, newSecretToken } from '../crypto/tokens.js';
import { withTransaction, type Db } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';

/**
 * Individual staff sessions on the clinic tablet (hito A, PROVISIONAL).
 *
 * How a real staff member proves who they are (clinic SSO, MFA, tablet
 * enrolment) is pending the security review and the clinic DPO (D-022). Until
 * then this uses the most restrictive setting we can defend without that
 * decision: one session per person, a short idle lock and a one-use
 * enrolment code issued by a clinic administrator. Nothing here is a final
 * choice and none of it may be used with real data.
 */
export type StaffRole = 'admission' | 'nurse' | 'desk' | 'clinic_admin';

export type StaffSessionPolicy = Readonly<{
  /** Idle lock: the session ends after this long without a request (P). */
  idleMinutes: number;
  /** Hard limit, even if always active (P). */
  absoluteMinutes: number;
  /** An enrolment code works once and only for this long (P). */
  enrollmentMinutes: number;
}>;

export const STAFF_SESSION_POLICY: StaffSessionPolicy = Object.freeze({
  idleMinutes: 5,
  absoluteMinutes: 480,
  enrollmentMinutes: 15,
});

export type StaffContext = Readonly<{
  sessionId: string;
  staffId: string;
  clinicId: string;
  role: StaffRole;
}>;

export type StaffSessionDeps = {
  db: Db;
  audit: AuditLog;
  now?: () => Date;
};

export class StaffSessionService {
  readonly #d: StaffSessionDeps;
  readonly #now: () => Date;

  constructor(deps: StaffSessionDeps) {
    this.#d = deps;
    this.#now = deps.now ?? (() => new Date());
  }

  /** A clinic administrator hands a member of their own clinic a one-use code. */
  async issueEnrollment(
    clinicId: string,
    adminId: string,
    staffId: string,
  ): Promise<{ code: string; expiresAt: Date }> {
    return withTransaction(this.#d.db, async (tx) => {
      const admin = await tx.query(
        `SELECT 1 FROM staff_user WHERE id = $1 AND clinic_id = $2 AND active AND role = 'clinic_admin'`,
        [adminId, clinicId],
      );
      if (admin.rowCount !== 1) throw new DomainError('forbidden');
      // Serialised per person: concurrent issues and enrolments queue on this row.
      const target = await tx.query(
        'SELECT 1 FROM staff_user WHERE id = $1 AND clinic_id = $2 AND active FOR UPDATE',
        [staffId, clinicId],
      );
      if (target.rowCount !== 1) throw new DomainError('not_found');
      // A new code cancels any earlier unused one for the same person.
      await tx.query(
        'UPDATE staff_enrollment SET used_at = $2 WHERE staff_id = $1 AND used_at IS NULL',
        [staffId, this.#now()],
      );
      const code = newSecretToken();
      const expiresAt = new Date(
        this.#now().getTime() + STAFF_SESSION_POLICY.enrollmentMinutes * 60_000,
      );
      await tx.query(
        `INSERT INTO staff_enrollment (staff_id, issued_by, code_hash, expires_at) VALUES ($1, $2, $3, $4)`,
        [staffId, adminId, hashToken(code), expiresAt],
      );
      await this.#d.audit.record(tx, {
        clinicId,
        actorId: adminId,
        type: 'staff.enrollment_issued',
      });
      return { code, expiresAt };
    });
  }

  /** Exchanges a one-use code for a session token, delivered once. */
  async enroll(code: unknown): Promise<{ sessionToken: string }> {
    if (!isWellFormedToken(code)) throw new DomainError('forbidden');
    const result = await withTransaction(this.#d.db, async (tx) => {
      // Look the code up without locking, then take the same per-person lock that
      // issuing a code takes (always staff row first, so the two cannot deadlock).
      const found = await tx.query<{ id: string; staff_id: string; clinic_id: string }>(
        `SELECT e.id, e.staff_id, s.clinic_id FROM staff_enrollment e
           JOIN staff_user s ON s.id = e.staff_id
          WHERE e.code_hash = $1 AND s.active`,
        [hashToken(code)],
      );
      const row = found.rows[0];
      if (!row) return null;
      await tx.query('SELECT 1 FROM staff_user WHERE id = $1 FOR UPDATE', [row.staff_id]);
      // Re-checked under the lock: a newer code or another enrolment may have
      // used or replaced this one while this request waited.
      const still = await tx.query(
        'SELECT 1 FROM staff_enrollment WHERE id = $1 AND used_at IS NULL AND expires_at > $2',
        [row.id, this.#now()],
      );
      if (still.rowCount !== 1) return null;
      const now = this.#now();
      // One session per person: starting one ends any earlier one.
      await tx.query(
        'UPDATE staff_session SET revoked_at = $2 WHERE staff_id = $1 AND revoked_at IS NULL',
        [row.staff_id, now],
      );
      await tx.query('UPDATE staff_enrollment SET used_at = $2 WHERE id = $1', [row.id, now]);
      const sessionToken = newSecretToken();
      await tx.query(
        `INSERT INTO staff_session (staff_id, token_hash, created_at, last_seen_at, expires_at)
         VALUES ($1, $2, $3, $3, $4)`,
        [
          row.staff_id,
          hashToken(sessionToken),
          now,
          new Date(now.getTime() + STAFF_SESSION_POLICY.absoluteMinutes * 60_000),
        ],
      );
      await this.#d.audit.record(tx, {
        clinicId: row.clinic_id,
        actorId: row.staff_id,
        type: 'staff.session_started',
      });
      return { sessionToken };
    });
    if (!result) {
      await this.#d.audit.record(this.#d.db, {
        type: 'staff.session_rejected',
        details: { reason: 'bad_code' },
      });
      throw new DomainError('forbidden');
    }
    return result;
  }

  /**
   * Resolves a token to a staff member, or null. Applies the idle lock and the
   * hard limit, and stops working the moment the person is deactivated.
   */
  async resolve(token: string | undefined): Promise<StaffContext | null> {
    if (!isWellFormedToken(token)) return null;
    return withTransaction(this.#d.db, async (tx) => {
      const now = this.#now();
      const r = await tx.query<{
        id: string;
        staff_id: string;
        clinic_id: string;
        role: StaffRole;
        active: boolean;
        last_seen_at: Date;
        expires_at: Date;
      }>(
        `SELECT ss.id, ss.staff_id, s.clinic_id, s.role, s.active, ss.last_seen_at, ss.expires_at
           FROM staff_session ss JOIN staff_user s ON s.id = ss.staff_id
          WHERE ss.token_hash = $1 AND ss.revoked_at IS NULL
            FOR UPDATE OF ss`,
        [hashToken(token)],
      );
      const row = r.rows[0];
      if (!row) return null;
      if (!row.active) {
        // Belt and braces: the database trigger already revokes on deactivation.
        await tx.query('UPDATE staff_session SET revoked_at = $2 WHERE id = $1', [row.id, now]);
        return null;
      }
      const idleEnd = row.last_seen_at.getTime() + STAFF_SESSION_POLICY.idleMinutes * 60_000;
      if (row.expires_at <= now || idleEnd <= now.getTime()) {
        await tx.query('UPDATE staff_session SET revoked_at = $2 WHERE id = $1', [row.id, now]);
        return null;
      }
      await tx.query('UPDATE staff_session SET last_seen_at = $2 WHERE id = $1', [row.id, now]);
      return Object.freeze({
        sessionId: row.id,
        staffId: row.staff_id,
        clinicId: row.clinic_id,
        role: row.role,
      });
    });
  }

  async logout(token: string | undefined): Promise<void> {
    const ctx = await this.resolve(token);
    if (!ctx) return;
    await withTransaction(this.#d.db, async (tx) => {
      await tx.query('UPDATE staff_session SET revoked_at = $2 WHERE id = $1', [
        ctx.sessionId,
        this.#now(),
      ]);
      await this.#d.audit.record(tx, {
        clinicId: ctx.clinicId,
        actorId: ctx.staffId,
        type: 'staff.session_ended',
      });
    });
  }
}
