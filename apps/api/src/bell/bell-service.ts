import { withTransaction, type Db } from '../db/pool.js';
import type { AuditLog } from '../audit/audit.js';
import type { CompanionContext } from '../companion/companion-service.js';
import { DomainError } from '../domain-errors.js';

/**
 * Silent Bell (F-08, D-005, D-006). The companion can ask for an update; the

 * request stays pending until Admission or nursing sends a CATALOGUE STATUS for the
 * case (D-035; before, only nursing). A message from the front desk never closes it (D-005). No free text exists on
 * either side (D-009).
 *
 * PROVISIONAL parameters (D-006): primary contact only (Q-07), available from
 * the start of the case, available again 60 minutes after a request, shown to
 * the front desk after 10 minutes pending (Q-01).
 */
export const BELL_POLICY = Object.freeze({ cooldownMinutes: 60, escalateAfterMinutes: 10 });

export type BellState = Readonly<{
  /** off = the clinic has not enabled the bell. */
  state: 'off' | 'available' | 'pending' | 'answered';
  requestedAt: string | null;
  /** When the companion may ask again; null while available or off. */
  availableAt: string | null;
}>;

export type PendingBell = Readonly<{
  bellId: string;
  caseId: string;
  publicCode: string;
  requestedAt: string;
  minutesPending: number;
  /** True from 10 minutes on: also shown at the front desk (D-006, provisional). */
  escalated: boolean;
}>;

export class BellService {
  readonly #db: Db;
  readonly #audit: AuditLog;
  readonly #now: () => Date;

  constructor(db: Db, audit: AuditLog, now: () => Date = () => new Date()) {
    this.#db = db;
    this.#audit = audit;
    this.#now = now;
  }

  async stateFor(ctx: CompanionContext): Promise<BellState> {
    const c = await this.#db.query<{ bell_enabled: boolean }>(
      'SELECT bell_enabled FROM clinic WHERE id = $1',
      [ctx.clinicId],
    );
    if (c.rows[0]?.bell_enabled !== true) {
      return Object.freeze({ state: 'off', requestedAt: null, availableAt: null });
    }
    const r = await this.#db.query<{ requested_at: Date; answered_at: Date | null }>(
      `SELECT requested_at, answered_at FROM bell_request
        WHERE case_id = $1 ORDER BY requested_at DESC LIMIT 1`,
      [ctx.caseId],
    );
    const last = r.rows[0];
    if (!last) return Object.freeze({ state: 'available', requestedAt: null, availableAt: null });
    const requestedAt = last.requested_at.toISOString();
    const availableAt = new Date(
      last.requested_at.getTime() + BELL_POLICY.cooldownMinutes * 60_000,
    );
    const inCooldown = availableAt.getTime() > this.#now().getTime();
    if (last.answered_at === null) {
      return Object.freeze({
        state: 'pending',
        requestedAt,
        availableAt: availableAt.toISOString(),
      });
    }
    return Object.freeze({
      state: inCooldown ? 'answered' : 'available',
      requestedAt,
      availableAt: inCooldown ? availableAt.toISOString() : null,
    });
  }

  /** The companion rings. Fails without revealing more than the state already shows. */
  async ring(ctx: CompanionContext): Promise<BellState> {
    if (ctx.role !== 'primary') throw new DomainError('forbidden');
    await withTransaction(this.#db, async (tx) => {
      const clinic = await tx.query<{ bell_enabled: boolean }>(
        'SELECT bell_enabled FROM clinic WHERE id = $1',
        [ctx.clinicId],
      );
      if (clinic.rows[0]?.bell_enabled !== true) throw new DomainError('forbidden');
      // Serialise concurrent taps of the same case.
      const c = await tx.query<{ state: string }>(
        'SELECT state FROM patient_case WHERE id = $1 FOR UPDATE',
        [ctx.caseId],
      );
      // After the discharge nobody can answer (a closed case admits no statuses).
      if (c.rows[0]?.state !== 'open') throw new DomainError('conflict');
      const last = await tx.query<{ requested_at: Date; answered_at: Date | null }>(
        `SELECT requested_at, answered_at FROM bell_request WHERE case_id = $1
          ORDER BY requested_at DESC LIMIT 1`,
        [ctx.caseId],
      );
      const prev = last.rows[0];
      const now = this.#now();
      if (prev && prev.answered_at === null) throw new DomainError('conflict');
      if (
        prev &&
        prev.requested_at.getTime() + BELL_POLICY.cooldownMinutes * 60_000 > now.getTime()
      ) {
        throw new DomainError('conflict');
      }
      await tx.query(
        'INSERT INTO bell_request (case_id, contact_id, requested_at) VALUES ($1, $2, $3)',
        [ctx.caseId, ctx.contactId, now],
      );
      await this.#audit.record(tx, {
        clinicId: ctx.clinicId,
        caseId: ctx.caseId,
        type: 'bell.requested',
      });
    });
    return this.stateFor(ctx);
  }

  /** Staff console: requests still unanswered, oldest first. */
  async pending(clinicId: string): Promise<PendingBell[]> {
    const now = this.#now();
    const r = await this.#db.query<{
      id: string;
      case_id: string;
      public_code: string;
      requested_at: Date;
    }>(
      `SELECT b.id, b.case_id, c.public_code, b.requested_at
         FROM bell_request b
         JOIN patient_case c ON c.id = b.case_id
        WHERE c.clinic_id = $1 AND b.answered_at IS NULL
        ORDER BY b.requested_at`,
      [clinicId],
    );
    return r.rows.map((row) => {
      const minutes = Math.floor((now.getTime() - row.requested_at.getTime()) / 60_000);
      return Object.freeze({
        bellId: row.id,
        caseId: row.case_id,
        publicCode: row.public_code,
        requestedAt: row.requested_at.toISOString(),
        minutesPending: minutes,
        escalated: minutes >= BELL_POLICY.escalateAfterMinutes,
      });
    });
  }

  /**
   * Any status sent by Admission or nursing answers the case's pending request
   * (D-035; it replaces "only nursing answers"). Returns whether one was closed.
   * The front desk sends no statuses, so it still cannot close a request (D-005).
   */
  async answerForCase(
    clinicId: string,
    staffId: string,
    caseId: string,
    statusEventId: string,
  ): Promise<boolean> {
    const b = await this.#db.query<{ id: string }>(
      `SELECT b.id FROM bell_request b JOIN patient_case c ON c.id = b.case_id
        WHERE b.case_id = $1 AND c.clinic_id = $2 AND b.answered_at IS NULL`,
      [caseId, clinicId],
    );
    const bellId = b.rows[0]?.id;
    if (!bellId) return false;
    try {
      await this.answer(clinicId, staffId, bellId, statusEventId);
      return true;
    } catch (e) {
      if (e instanceof DomainError && e.code === 'not_found') return false; // closed meanwhile
      throw e;
    }
  }

  /**
   * A nurse answers by pointing at a status she sent for the same case after
   * the request. Anything else (another case, an undone status, one that
   * predates the request) is refused, so the bell can only close with a real
   * catalogue answer.
   */
  async answer(
    clinicId: string,
    staffId: string,
    bellId: string,
    statusEventId: string,
  ): Promise<void> {
    await withTransaction(this.#db, async (tx) => {
      const b = await tx.query<{ case_id: string; requested_at: Date }>(
        `SELECT b.case_id, b.requested_at FROM bell_request b
           JOIN patient_case c ON c.id = b.case_id
          WHERE b.id = $1 AND c.clinic_id = $2 AND b.answered_at IS NULL FOR UPDATE OF b`,
        [bellId, clinicId],
      );
      const bell = b.rows[0];
      if (!bell) throw new DomainError('not_found');
      const e = await tx.query(
        `SELECT 1 FROM status_event
          WHERE id = $1 AND case_id = $2 AND author_id = $3 AND undone_at IS NULL
            AND created_at >= $4`,
        [statusEventId, bell.case_id, staffId, bell.requested_at],
      );
      if (e.rowCount !== 1) throw new DomainError('invalid_input');
      await tx.query(
        `UPDATE bell_request SET answered_at = $2, answered_by = $3, answer_event_id = $4
          WHERE id = $1`,
        [bellId, this.#now(), staffId, statusEventId],
      );
      await this.#audit.record(tx, {
        clinicId,
        actorId: staffId,
        caseId: bell.case_id,
        type: 'bell.answered',
      });
    });
  }
}
