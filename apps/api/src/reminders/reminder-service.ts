import type { Db } from '../db/pool.js';

/**
 * Hito B, "nadie actualiza": tells STAFF which open cases have had no new notice
 * for longer than the clinic's threshold. The system never writes to the
 * companion by itself (no automatic "still in theatre"); it only nudges staff.
 * PROVISIONAL threshold: 30 min by default, per clinic (5-240).
 */
export type StaleCase = Readonly<{
  caseId: string;
  publicCode: string;
  /** Latest live notice, or case creation if none was ever sent. */
  lastActivityAt: string;
  minutesSince: number;
}>;

export class ReminderService {
  readonly #db: Db;
  readonly #now: () => Date;

  constructor(db: Db, now: () => Date = () => new Date()) {
    this.#db = db;
    this.#now = now;
  }

  async staleCases(clinicId: string): Promise<StaleCase[]> {
    const now = this.#now();
    const r = await this.#db.query<{ id: string; public_code: string; last_at: Date }>(
      `SELECT c.id, c.public_code,
              COALESCE((SELECT max(e.created_at) FROM status_event e
                         WHERE e.case_id = c.id AND e.undone_at IS NULL), c.created_at) AS last_at
         FROM patient_case c
         JOIN clinic cl ON cl.id = c.clinic_id
        WHERE c.clinic_id = $1
          AND c.state = 'open'
          AND EXISTS (SELECT 1 FROM patient_authorization pa
                       WHERE pa.case_id = c.id AND pa.revoked_at IS NULL)
          AND COALESCE((SELECT max(e.created_at) FROM status_event e
                         WHERE e.case_id = c.id AND e.undone_at IS NULL), c.created_at)
              <= $2::timestamptz - make_interval(mins => cl.stale_after_minutes)
        ORDER BY last_at`,
      [clinicId, now],
    );
    return r.rows.map((row) =>
      Object.freeze({
        caseId: row.id,
        publicCode: row.public_code,
        lastActivityAt: row.last_at.toISOString(),
        minutesSince: Math.floor((now.getTime() - row.last_at.getTime()) / 60_000),
      }),
    );
  }
}
