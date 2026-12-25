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
/**
 * Where a person the patient authorised stands (ADR 0010). Never the phone number.
 * 'unopened' = the link was sent and nobody has opened it yet: Admission should check the number.
 */
export type ContactStatus = 'linked' | 'unopened' | 'declined' | 'blocked' | 'expired' | 'not_sent';

export type ConsoleContact = Readonly<{
  contactId: string;
  role: 'primary' | 'secondary';
  name: string | null;
  status: ContactStatus;
}>;

export type ConsoleAlert = Readonly<{
  alertId: string;
  caseId: string;
  publicCode: string;
  contactName: string | null;
  kind: 'declined' | 'name_failed';
  createdAt: string;
}>;

export type ConsoleCase = Readonly<{
  caseId: string;
  publicCode: string;
  firstName: string;
  lastUpdateAt: string | null;
  bellPending: boolean;
  contacts: readonly ConsoleContact[];
}>;

export type ConsoleCatalog = Readonly<{
  statuses: readonly {
    id: string;
    label: string;
    kind: 'info' | 'action';
    /** Places that go with this status; null = any, empty = none. */
    placeIds: readonly string[] | null;
    allowsDelay: boolean;
  }[];
  places: readonly { id: string; label: string }[];
  delays: readonly { id: string; label: string }[];
}>;

export type ConsoleSnapshot = Readonly<{
  role: StaffContext['role'];
  cases: readonly ConsoleCase[];
  catalog: ConsoleCatalog;
  bells: readonly PendingBell[];
  stale: readonly StaleCase[];
  /** Only for roles that act on them (Admission, administrator); empty for the rest. */
  alerts: readonly ConsoleAlert[];
}>;

const ALERT_ROLES: readonly StaffContext['role'][] = ['admission', 'clinic_admin'];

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
    const keys = new Map<string, Buffer>();
    for (const r of rows.rows) {
      keys.set(r.id, this.#keys.unwrapCaseKey(ctx.clinicId, r.id, r.key_version, r.wrapped_key));
    }
    const contactRows = await this.#db.query<{
      id: string;
      case_id: string;
      role: 'primary' | 'secondary';
      name_enc: Buffer | null;
      declined_at: Date | null;
      linked: boolean;
      token_state: string | null;
      token_live: boolean | null;
      blocked: boolean;
    }>(
      `SELECT ct.id, ct.case_id, ct.role, ct.name_enc, ct.declined_at,
              EXISTS (SELECT 1 FROM companion_access a JOIN device d ON d.access_id = a.id
                       WHERE a.contact_id = ct.id AND a.revoked_at IS NULL AND d.revoked_at IS NULL) AS linked,
              lt.state AS token_state, (lt.expires_at > now()) AS token_live,
              EXISTS (SELECT 1 FROM admission_alert al
                       WHERE al.contact_id = ct.id AND al.kind = 'name_failed' AND al.seen_at IS NULL) AS blocked
         FROM contact ct
         JOIN patient_case c ON c.id = ct.case_id
         LEFT JOIN LATERAL (SELECT t.state, t.expires_at FROM claim_token t
                             WHERE t.contact_id = ct.id ORDER BY t.created_at DESC LIMIT 1) lt ON true
        WHERE c.clinic_id = $1 AND c.state = 'open' AND ct.removed_at IS NULL
        ORDER BY ct.created_at`,
      [ctx.clinicId],
    );
    const contactsByCase = new Map<string, ConsoleContact[]>();
    for (const ct of contactRows.rows) {
      const key = keys.get(ct.case_id);
      if (!key) continue;
      let status: ContactStatus = 'not_sent';
      if (ct.linked) status = 'linked';
      else if (ct.declined_at) status = 'declined';
      else if (ct.blocked) status = 'blocked';
      else if (ct.token_state === 'issued' || ct.token_state === 'pending_approval') {
        status = ct.token_live ? 'unopened' : 'expired';
      }
      const list = contactsByCase.get(ct.case_id) ?? [];
      list.push(
        Object.freeze({
          contactId: ct.id,
          role: ct.role,
          name: ct.name_enc ? decryptField(key, ct.case_id, 'contact_name', ct.name_enc) : null,
          status,
        }),
      );
      contactsByCase.set(ct.case_id, list);
    }
    const cases = rows.rows.map((r) => {
      const key = keys.get(r.id);
      if (!key) throw new Error('case key missing');
      return Object.freeze({
        caseId: r.id,
        publicCode: r.public_code,
        firstName: decryptField(key, r.id, 'first_name', r.first_name_enc),
        lastUpdateAt: r.last_at?.toISOString() ?? null,
        bellPending: pendingIds.has(r.id),
        contacts: contactsByCase.get(r.id) ?? [],
      });
    });
    const alerts: ConsoleAlert[] = [];
    if (ALERT_ROLES.includes(ctx.role)) {
      const a = await this.#db.query<{
        id: string;
        case_id: string;
        kind: 'declined' | 'name_failed';
        created_at: Date;
        public_code: string;
        name_enc: Buffer | null;
      }>(
        `SELECT al.id, al.case_id, al.kind, al.created_at, c.public_code, ct.name_enc
           FROM admission_alert al
           JOIN patient_case c ON c.id = al.case_id
           JOIN contact ct ON ct.id = al.contact_id
          WHERE al.clinic_id = $1 AND al.seen_at IS NULL AND c.state = 'open'
          ORDER BY al.created_at`,
        [ctx.clinicId],
      );
      for (const row of a.rows) {
        const key = keys.get(row.case_id);
        alerts.push(
          Object.freeze({
            alertId: row.id,
            caseId: row.case_id,
            publicCode: row.public_code,
            contactName:
              key && row.name_enc
                ? decryptField(key, row.case_id, 'contact_name', row.name_enc)
                : null,
            kind: row.kind,
            createdAt: row.created_at.toISOString(),
          }),
        );
      }
    }
    const statuses = await this.#db.query<{
      id: string;
      label_es: string;
      kind: 'info' | 'action';
      place_policy: 'none' | 'listed' | 'any';
      delay_policy: 'none' | 'any';
      place_ids: string[] | null;
    }>(
      `SELECT s.id, s.label_es, s.kind, s.place_policy, s.delay_policy,
              (SELECT array_agg(sp.place_option_id::text) FROM status_place sp WHERE sp.status_id = s.id) AS place_ids
         FROM catalog_status s WHERE s.clinic_id = $1 AND s.active ORDER BY s.sort_order`,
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
        statuses: statuses.rows.map((s) => ({
          id: s.id,
          label: s.label_es,
          kind: s.kind,
          placeIds:
            s.place_policy === 'any' ? null : s.place_policy === 'none' ? [] : (s.place_ids ?? []),
          allowsDelay: s.delay_policy === 'any',
        })),
        places: options.rows
          .filter((o) => o.variable === 'place')
          .map((o) => ({ id: o.id, label: o.label_es })),
        delays: options.rows
          .filter((o) => o.variable === 'delay')
          .map((o) => ({ id: o.id, label: o.label_es })),
      }),
      bells,
      stale: this.#reminders ? await this.#reminders.staleCases(ctx.clinicId) : [],
      alerts,
    });
  }
}
