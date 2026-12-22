import type { AuditLog } from '../audit/audit.js';
import { hashToken, isWellFormedToken, newSecretToken } from '../crypto/tokens.js';
import { withTransaction, type Db } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';
import { dummyHash, hashPassword, passwordProblem, verifyPassword } from './password.js';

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
  /** Wrong passwords in a row before the account is locked (P). */
  maxFailedLogins: number;
  /** How long a locked account refuses every attempt, even the right password (P). */
  lockMinutes: number;
}>;

export const STAFF_SESSION_POLICY: StaffSessionPolicy = Object.freeze({
  idleMinutes: 5,
  absoluteMinutes: 480,
  enrollmentMinutes: 15,
  maxFailedLogins: 5,
  lockMinutes: 15,
});

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,39}$/;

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
   * `touch: false` checks without extending the idle lock (passive polling).
   */
  async resolve(token: string | undefined, touch = true): Promise<StaffContext | null> {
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
      // A passive refresh (a screen left open) never extends the idle lock.
      if (touch) {
        await tx.query('UPDATE staff_session SET last_seen_at = $2 WHERE id = $1', [row.id, now]);
      }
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

  /** A clinic administrator creates a person of their own clinic (no credentials yet). */
  async createUser(
    clinicId: string,
    adminId: string,
    displayName: unknown,
    role: unknown,
  ): Promise<{ staffId: string }> {
    const roles: readonly StaffRole[] = ['admission', 'nurse', 'desk', 'clinic_admin'];
    if (
      typeof displayName !== 'string' ||
      displayName.trim().length < 1 ||
      displayName.trim().length > 80 ||
      typeof role !== 'string' ||
      !roles.includes(role as StaffRole)
    ) {
      throw new DomainError('invalid_input');
    }
    return withTransaction(this.#d.db, async (tx) => {
      const admin = await tx.query(
        `SELECT 1 FROM staff_user WHERE id = $1 AND clinic_id = $2 AND active AND role = 'clinic_admin'`,
        [adminId, clinicId],
      );
      if (admin.rowCount !== 1) throw new DomainError('forbidden');
      const r = await tx.query<{ id: string }>(
        `INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1, $2, $3) RETURNING id`,
        [clinicId, role, displayName.trim()],
      );
      const staffId = r.rows[0]?.id;
      if (!staffId) throw new Error('staff insert returned no id');
      await this.#d.audit.record(tx, {
        clinicId,
        actorId: adminId,
        type: 'staff.user_created',
        details: { role },
      });
      return { staffId };
    });
  }

  /**
   * First use: the one-use code lets the person choose their user name and
   * password and starts their session. The code is consumed only if everything
   * is valid, so a rejected password does not burn it.
   */
  async activate(
    code: unknown,
    usernameRaw: unknown,
    password: unknown,
  ): Promise<{ sessionToken: string }> {
    if (!isWellFormedToken(code) || typeof usernameRaw !== 'string') {
      throw new DomainError('forbidden');
    }
    const username = usernameRaw.trim().toLowerCase();
    if (!USERNAME.test(username) || passwordProblem(password, username) !== null) {
      throw new DomainError('invalid_input');
    }
    // Cheap check first: a code that does not exist, was used or has expired never
    // reaches the costly hash. The authoritative check is repeated under the lock below.
    const usable = await this.#d.db.query(
      `SELECT 1 FROM staff_enrollment e JOIN staff_user s ON s.id = e.staff_id
        WHERE e.code_hash = $1 AND e.used_at IS NULL AND e.expires_at > $2 AND s.active`,
      [hashToken(code), this.#now()],
    );
    if (usable.rowCount !== 1) {
      await this.#d.audit.record(this.#d.db, {
        type: 'staff.session_rejected',
        details: { reason: 'bad_code' },
      });
      throw new DomainError('forbidden');
    }
    const passwordHash = await hashPassword(password as string);
    const result = await withTransaction(this.#d.db, async (tx) => {
      const found = await tx.query<{ id: string; staff_id: string; clinic_id: string }>(
        `SELECT e.id, e.staff_id, s.clinic_id FROM staff_enrollment e
           JOIN staff_user s ON s.id = e.staff_id
          WHERE e.code_hash = $1 AND s.active`,
        [hashToken(code)],
      );
      const row = found.rows[0];
      if (!row) return null;
      await tx.query('SELECT 1 FROM staff_user WHERE id = $1 FOR UPDATE', [row.staff_id]);
      const still = await tx.query(
        'SELECT 1 FROM staff_enrollment WHERE id = $1 AND used_at IS NULL AND expires_at > $2',
        [row.id, this.#now()],
      );
      if (still.rowCount !== 1) return null;
      const now = this.#now();
      try {
        await tx.query(
          `UPDATE staff_user SET username = $2, password_hash = $3, failed_logins = 0, locked_until = NULL
            WHERE id = $1`,
          [row.staff_id, username, passwordHash],
        );
      } catch (err) {
        if ((err as { code?: string }).code === '23505') throw new DomainError('conflict');
        throw err;
      }
      await tx.query('UPDATE staff_enrollment SET used_at = $2 WHERE id = $1', [row.id, now]);
      const sessionToken = await this.#startSession(tx, row.staff_id, now);
      await this.#d.audit.record(tx, {
        clinicId: row.clinic_id,
        actorId: row.staff_id,
        type: 'staff.activated',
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
   * User name and password sign-in. Every failure looks the same from outside
   * (unknown user, wrong password, locked, deactivated) and costs the same
   * time. Five wrong passwords lock the account for 15 minutes, during which
   * even the right password is refused. Starting a session ends the person's
   * earlier one, which is how a shared station switches user.
   */
  async login(usernameRaw: unknown, password: unknown): Promise<{ sessionToken: string }> {
    const fail = async (reason: string): Promise<never> => {
      await this.#d.audit.record(this.#d.db, {
        type: 'staff.login_failed',
        details: { reason },
      });
      throw new DomainError('forbidden');
    };
    if (typeof usernameRaw !== 'string' || typeof password !== 'string') return fail('bad_input');
    const username = usernameRaw.trim().toLowerCase();
    if (!USERNAME.test(username) || password.length === 0 || password.length > 128) {
      await verifyPassword(password.slice(0, 128), await dummyHash());
      return fail('bad_credentials');
    }
    // Looked up and verified before any lock is taken, so the slow hash never
    // holds a row lock; the counters are then updated under the lock.
    const peek = await this.#d.db.query<{ id: string; password_hash: string | null }>(
      'SELECT id, password_hash FROM staff_user WHERE username = $1',
      [username],
    );
    const candidate = peek.rows[0];
    const ok = await verifyPassword(password, candidate?.password_hash ?? (await dummyHash()));
    if (!candidate || candidate.password_hash === null) return fail('bad_credentials');

    const outcome = await withTransaction(this.#d.db, async (tx) => {
      const now = this.#now();
      const r = await tx.query<{
        clinic_id: string;
        active: boolean;
        locked_until: Date | null;
        failed_logins: number;
        password_hash: string | null;
      }>(
        `SELECT clinic_id, active, locked_until, failed_logins, password_hash
           FROM staff_user WHERE id = $1 FOR UPDATE`,
        [candidate.id],
      );
      const u = r.rows[0];
      if (!u || !u.active) return { kind: 'denied' as const, reason: 'bad_credentials' };
      if (u.locked_until && u.locked_until > now) {
        return { kind: 'denied' as const, reason: 'locked' };
      }
      // The password may have been changed while the hash was computed.
      if (!ok || u.password_hash !== candidate.password_hash) {
        const failed = u.failed_logins + 1;
        const lock = failed >= STAFF_SESSION_POLICY.maxFailedLogins;
        await tx.query(
          'UPDATE staff_user SET failed_logins = $2, locked_until = $3 WHERE id = $1',
          [
            candidate.id,
            lock ? 0 : failed,
            lock ? new Date(now.getTime() + STAFF_SESSION_POLICY.lockMinutes * 60_000) : null,
          ],
        );
        if (lock) {
          await this.#d.audit.record(tx, {
            clinicId: u.clinic_id,
            actorId: candidate.id,
            type: 'staff.locked',
          });
        }
        return { kind: 'denied' as const, reason: 'bad_credentials' };
      }
      await tx.query('UPDATE staff_user SET failed_logins = 0, locked_until = NULL WHERE id = $1', [
        candidate.id,
      ]);
      const sessionToken = await this.#startSession(tx, candidate.id, now);
      await this.#d.audit.record(tx, {
        clinicId: u.clinic_id,
        actorId: candidate.id,
        type: 'staff.session_started',
      });
      return { kind: 'ok' as const, sessionToken };
    });
    if (outcome.kind === 'denied') return fail(outcome.reason);
    return { sessionToken: outcome.sessionToken };
  }

  /** One session per person: starting one ends any earlier one. */
  async #startSession(tx: import('../db/pool.js').Tx, staffId: string, now: Date): Promise<string> {
    await tx.query(
      'UPDATE staff_session SET revoked_at = $2 WHERE staff_id = $1 AND revoked_at IS NULL',
      [staffId, now],
    );
    const sessionToken = newSecretToken();
    await tx.query(
      `INSERT INTO staff_session (staff_id, token_hash, created_at, last_seen_at, expires_at)
       VALUES ($1, $2, $3, $3, $4)`,
      [
        staffId,
        hashToken(sessionToken),
        now,
        new Date(now.getTime() + STAFF_SESSION_POLICY.absoluteMinutes * 60_000),
      ],
    );
    return sessionToken;
  }
}
