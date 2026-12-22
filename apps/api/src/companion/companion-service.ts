import { decryptField, type KeyService } from '../crypto/key-service.js';
import { hashToken, isWellFormedToken } from '../crypto/tokens.js';
import type { Db } from '../db/pool.js';
import type { Language } from '../notify/notifier.js';

/**
 * Companion side (F-05). A device session is valid only while every link of the
 * chain is valid: device, access, contact, patient authorisation and case
 * expiry. Checked on every request, with no cache (RT-06).
 *
 * PROVISIONAL: milestone 2 adds proof of possession of the device key
 * (TECHNICAL_FRAMEWORK_ES §6.1); until then the session cookie is a bearer secret.
 */
export type CompanionContext = Readonly<{
  clinicId: string;
  caseId: string;
  contactId: string;
  role: 'primary' | 'secondary';
  language: Language;
}>;

export type TimelineEntry = Readonly<{
  at: string;
  label: string;
  kind: 'info' | 'action';
  place: string | null;
  /** Where to go and why, with whether to go now (hito B, "no sé adónde ir"). */
  placeInfo: Readonly<{ directions: string | null; purpose: string | null; goNow: boolean }> | null;
  delay: string | null;
}>;

export type Timeline = Readonly<{
  firstName: string;
  caseCode: string;
  clinicPhone: string;
  language: Language;
  /** Time of the latest notice, so the companion can see the case is alive; null if none yet. */
  lastUpdateAt: string | null;
  entries: readonly TimelineEntry[];
}>;

// Column names come from this fixed choice, never from user input.
const labelColumn = (l: Language): 'label_es' | 'label_en' =>
  l === 'en' ? 'label_en' : 'label_es';

export class CompanionService {
  readonly #db: Db;
  readonly #keys: KeyService;
  readonly #now: () => Date;

  constructor(db: Db, keys: KeyService, now: () => Date = () => new Date()) {
    this.#db = db;
    this.#keys = keys;
    this.#now = now;
  }

  /** Returns null for any invalid session; callers must not reveal why. */
  async resolveSession(sessionToken: unknown): Promise<CompanionContext | null> {
    if (!isWellFormedToken(sessionToken)) return null;
    const r = await this.#db.query<{
      clinic_id: string;
      case_id: string;
      contact_id: string;
      role: 'primary' | 'secondary';
      language: Language;
    }>(
      `SELECT c.clinic_id, c.id AS case_id, ct.id AS contact_id, ct.role, ct.language
         FROM device d
         JOIN companion_access a ON a.id = d.access_id
         JOIN contact ct        ON ct.id = a.contact_id
         JOIN patient_case c    ON c.id = ct.case_id
        WHERE d.session_hash = $1
          AND d.revoked_at IS NULL
          AND a.revoked_at IS NULL
          AND ct.removed_at IS NULL
          AND (c.access_expires_at IS NULL OR c.access_expires_at > $2)
          AND EXISTS (SELECT 1 FROM patient_authorization pa
                       WHERE pa.case_id = c.id AND pa.revoked_at IS NULL)`,
      [hashToken(sessionToken), this.#now()],
    );
    const row = r.rows[0];
    if (!row) return null;
    return Object.freeze({
      clinicId: row.clinic_id,
      caseId: row.case_id,
      contactId: row.contact_id,
      role: row.role,
      language: row.language,
    });
  }

  async timeline(ctx: CompanionContext, language: Language = ctx.language): Promise<Timeline> {
    const c = await this.#db.query<{
      public_code: string;
      first_name_enc: Buffer;
      contact_phone: string;
      key_version: number;
      wrapped_key: Buffer;
    }>(
      `SELECT c.public_code, c.first_name_enc, cl.contact_phone, k.key_version, k.wrapped_key
         FROM patient_case c
         JOIN clinic cl  ON cl.id = c.clinic_id
         JOIN case_key k ON k.case_id = c.id
        WHERE c.id = $1 AND c.clinic_id = $2`,
      [ctx.caseId, ctx.clinicId],
    );
    const row = c.rows[0];
    if (!row) throw new Error('Case vanished while session was valid');
    const key = this.#keys.unwrapCaseKey(
      ctx.clinicId,
      ctx.caseId,
      row.key_version,
      row.wrapped_key,
    );
    const col = labelColumn(language);
    const lang = col === 'label_en' ? 'en' : 'es'; // fixed choice, never user input
    const ev = await this.#db.query<{
      created_at: Date;
      label: string;
      kind: 'info' | 'action';
      place: string | null;
      place_id: string | null;
      directions: string | null;
      purpose: string | null;
      go_now: boolean | null;
      delay: string | null;
    }>(
      `SELECT e.created_at, s.${col} AS label, s.kind, p.${col} AS place, p.id AS place_id,
              p.directions_${lang} AS directions, p.purpose_${lang} AS purpose, p.go_now,
              d.${col} AS delay
         FROM status_event e
         JOIN catalog_status s ON s.id = e.catalog_status_id
         LEFT JOIN variable_option p ON p.id = e.place_option_id
         LEFT JOIN variable_option d ON d.id = e.delay_option_id
        WHERE e.case_id = $1 AND e.undone_at IS NULL
        ORDER BY e.created_at, e.seq`,
      [ctx.caseId],
    );
    return Object.freeze({
      firstName: decryptField(key, ctx.caseId, 'first_name', row.first_name_enc),
      caseCode: row.public_code,
      clinicPhone: row.contact_phone,
      language,
      lastUpdateAt: ev.rows.at(-1)?.created_at.toISOString() ?? null,
      entries: ev.rows.map((e) =>
        Object.freeze({
          at: e.created_at.toISOString(),
          label: e.label,
          kind: e.kind,
          place: e.place,
          placeInfo: e.place_id
            ? Object.freeze({
                directions: e.directions,
                purpose: e.purpose,
                goNow: e.go_now === true,
              })
            : null,
          delay: e.delay,
        }),
      ),
    });
  }
}
