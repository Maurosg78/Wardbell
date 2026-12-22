import { decryptField, type KeyService } from '../crypto/key-service.js';
import type { Db } from '../db/pool.js';
import type { BellService, PendingBell } from '../bell/bell-service.js';
import type { ReminderService, StaleCase } from '../reminders/reminder-service.js';
import type { StaffContext } from '../staff/staff-session-service.js';

/**
 * One read for the staff console (hito B web, PROVISIONAL). The console shows
 * what staff may already see: the first name and public code of the clinic's
 * open cases, the clinic's catalogue and the Bell / reminder lists. The clinic
 * always comes from the session. Spanish labels only for now; English for the
 * staff console is pending (D-012 allows ES/EN).
 */
export type ConsoleCase = Readonly<{
  caseId: string;
  publicCode: string;
  firstName: string;
  lastUpdateAt: string | null;
  bellPending: boolean;
}>;

export type ConsoleCatalog = Readonly<{
  statuses: readonly { id: string; label: string; kind: 'info' | 'action' }[];
  places: readonly { id: string; label: string }[];
  delays: readonly { id: string; label: string }[];
}>;

export type ConsoleSnapshot = Readonly<{
  role: StaffContext['role'];
  cases: readonly ConsoleCase[];
  catalog: ConsoleCatalog;
  bells: readonly PendingBell[];
  stale: readonly StaleCase[];
}>;

export class ConsoleService {
  readonly #db: Db;
  readonly #keys: KeyService;
  readonly #bell: BellService | undefined;
  readonly #reminders: ReminderService | undefined;

  constructor(deps: { db: Db; keys: KeyService; bell?: BellService; reminders?: ReminderService }) {
    this.#db = deps.db;
    this.#keys = deps.keys;
    this.#bell = deps.bell;
    this.#reminders = deps.reminders;
  }

  async snapshot(ctx: StaffContext): Promise<ConsoleSnapshot> {
    const rows = await this.#db.query<{
      id: string;
      public_code: string;
      first_name_enc: Buffer;
      key_version: number;
      wrapped_key: Buffer;
      last_at: Date | null;
    }>(
      `SELECT c.id, c.public_code, c.first_name_enc, k.key_version, k.wrapped_key,
              (SELECT max(e.created_at) FROM status_event e
                WHERE e.case_id = c.id AND e.undone_at IS NULL) AS last_at
         FROM patient_case c JOIN case_key k ON k.case_id = c.id
        WHERE c.clinic_id = $1 AND c.state = 'open'
        ORDER BY c.created_at DESC
        LIMIT 200`,
      [ctx.clinicId],
    );
    const bells = this.#bell ? await this.#bell.pending(ctx.clinicId) : [];
    const pendingIds = new Set(bells.map((b) => b.caseId));
    const cases = rows.rows.map((r) => {
      const key = this.#keys.unwrapCaseKey(ctx.clinicId, r.id, r.key_version, r.wrapped_key);
      return Object.freeze({
        caseId: r.id,
        publicCode: r.public_code,
        firstName: decryptField(key, r.id, 'first_name', r.first_name_enc),
        lastUpdateAt: r.last_at?.toISOString() ?? null,
        bellPending: pendingIds.has(r.id),
      });
    });
    const statuses = await this.#db.query<{
      id: string;
      label_es: string;
      kind: 'info' | 'action';
    }>(
      `SELECT id, label_es, kind FROM catalog_status WHERE clinic_id = $1 AND active ORDER BY sort_order`,
      [ctx.clinicId],
    );
    const options = await this.#db.query<{
      id: string;
      variable: 'place' | 'delay';
      label_es: string;
    }>(
      `SELECT id, variable, label_es FROM variable_option WHERE clinic_id = $1 AND active
        ORDER BY variable, sort_order`,
      [ctx.clinicId],
    );
    return Object.freeze({
      role: ctx.role,
      cases,
      catalog: Object.freeze({
        statuses: statuses.rows.map((s) => ({ id: s.id, label: s.label_es, kind: s.kind })),
        places: options.rows
          .filter((o) => o.variable === 'place')
          .map((o) => ({ id: o.id, label: o.label_es })),
        delays: options.rows
          .filter((o) => o.variable === 'delay')
          .map((o) => ({ id: o.id, label: o.label_es })),
      }),
      bells,
      stale: this.#reminders ? await this.#reminders.staleCases(ctx.clinicId) : [],
    });
  }
}
