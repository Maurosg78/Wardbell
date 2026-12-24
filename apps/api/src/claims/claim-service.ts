import { z } from 'zod';
import type { AuditLog } from '../audit/audit.js';
import { decryptField, type KeyService } from '../crypto/key-service.js';
import { hashToken, isWellFormedToken, newSecretToken, newShortCode } from '../crypto/tokens.js';
import { withTransaction, type Db, type Tx } from '../db/pool.js';
import { DomainError } from '../domain-errors.js';
import type { Language, Notifier } from '../notify/notifier.js';
import { INVITE_TEXT } from '../notify/notifier.js';
import { patientNameMatches } from './name-match.js';

/**
 * Companion onboarding (F-02, F-03, D-018, TECHNICAL_FRAMEWORK_ES §6).
 *
 * Two credentials with separate life cycles (RT-05):
 *  - claim token (QR or invitation): one use, short expiry, only its hash stored;
 *  - companion access + device session: revocable, ends with the case policy.
 *
 * An invitation (the neutral SMS) links the first phone only after the person types the
 * patient's first name (three attempts) and accepts; "No" cancels the link and Admission is
 * told. A QR is still approved by staff with the short code (fallback, person present).
 *
 * PROVISIONAL values pending the security review and the DPO (Q-15, Q-21, §6.2):
 * QR lifetime, invitation lifetime, device limit and name attempts.
 */
export type ClaimPolicy = Readonly<{
  qrMinutes: number;
  inviteMinutes: number;
  maxDevicesPerContact: number;
  maxNameAttempts: number;
}>;

export const CLAIM_POLICY: ClaimPolicy = Object.freeze({
  qrMinutes: 15, // Q-21 (P)
  inviteMinutes: 24 * 60, // (P) until the case access policy replaces it
  maxDevicesPerContact: 2, // Q-15 (P)
  maxNameAttempts: 3, // ADR 0010 (P)
});

/** Public part of a P-256 key made non-extractable in the browser (WebCrypto). */
export const DevicePublicKey = z
  .object({
    kty: z.literal('EC'),
    crv: z.literal('P-256'),
    x: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    y: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  })
  .strict(); // rejects private material such as "d"

export const ClaimRequestInput = z
  .object({
    token: z.string().refine(isWellFormedToken),
    devicePublicKey: DevicePublicKey,
    privacyAccepted: z.literal(true),
    language: z.enum(['es', 'en']),
    whatsappOptIn: z.boolean().default(false),
    /** What the contact typed as the patient's first name (required for an invitation). */
    patientName: z.string().trim().min(1).max(80).optional(),
  })
  .strict();
export type ClaimRequestInput = z.input<typeof ClaimRequestInput>;

export type ClaimRequestResult =
  | { status: 'pending_approval'; requestSecret: string; shortCode: string }
  | { status: 'linked'; sessionToken: string }
  | { status: 'name_mismatch'; attemptsLeft: number }
  | { status: 'blocked' };

export type PollResult =
  | { status: 'pending_approval' }
  | { status: 'linked'; sessionToken: string }
  | { status: 'closed' };

export type ClaimServiceDeps = {
  db: Db;
  keys: KeyService;
  audit: AuditLog;
  notifier: Notifier;
  publicBaseUrl: string;
  now?: () => Date;
};

type TokenRow = {
  id: string;
  case_id: string;
  clinic_id: string;
  contact_id: string;
  kind: 'qr' | 'invite';
  state: string;
  expires_at: Date;
};

export class ClaimService {
  readonly #d: ClaimServiceDeps;
  constructor(deps: ClaimServiceDeps) {
    this.#d = deps;
  }

  #now(): Date {
    return this.#d.now?.() ?? new Date();
  }

  /** Admission shows this token as a QR for one contact. Older unused tokens are cancelled. */
  async issueQr(
    clinicId: string,
    staffId: string,
    contactId: string,
  ): Promise<{ token: string; tokenId: string; expiresAt: Date }> {
    return withTransaction(this.#d.db, (tx) => this.#issue(tx, clinicId, staffId, contactId, 'qr'));
  }

  /** Sends a neutral invitation with a claim link to an absent contact (§6.2). */
  async sendInvite(
    clinicId: string,
    staffId: string,
    contactId: string,
  ): Promise<'sent' | 'failed'> {
    const { token, phone, language, caseId } = await withTransaction(this.#d.db, async (tx) => {
      const issued = await this.#issue(tx, clinicId, staffId, contactId, 'invite');
      const c = await tx.query<{ case_id: string; phone_enc: Buffer; language: Language }>(
        'SELECT case_id, phone_enc, language FROM contact WHERE id = $1',
        [contactId],
      );
      const row = c.rows[0];
      if (!row) throw new DomainError('not_found');
      const key = await this.#caseKey(tx, clinicId, row.case_id);
      return {
        token: issued.token,
        phone: decryptField(key, row.case_id, 'phone', row.phone_enc),
        language: row.language,
        caseId: row.case_id,
      };
    });
    // The token travels in the URL fragment, which browsers never send to servers.
    const link = new URL(`/c/claim#${token}`, this.#d.publicBaseUrl).toString();
    const text = language === 'en' ? INVITE_TEXT.en : INVITE_TEXT.es;
    let result: 'sent' | 'failed' = 'sent';
    let providerRef: string | null = null;
    try {
      providerRef = (await this.#d.notifier.send({ to: phone, language, text, link })).providerRef;
    } catch {
      result = 'failed';
    }
    await this.#d.db.query(
      'INSERT INTO notification_attempt (contact_id, channel, provider_ref, result) VALUES ($1, $2, $3, $4)',
      [contactId, this.#d.notifier.channel, providerRef, result],
    );
    await this.#d.audit.record(this.#d.db, {
      clinicId,
      caseId,
      type: 'notification.sent',
      details: { kind: 'invite', channel: this.#d.notifier.channel, result },
    });
    return result;
  }

  /**
   * Called by the phone with POST after the companion accepts the privacy notice.
   * Opening the link (GET) never reaches this (RT-04, A8).
   */
  async requestClaim(raw: ClaimRequestInput): Promise<ClaimRequestResult> {
    const parsed = ClaimRequestInput.safeParse(raw);
    if (!parsed.success) throw new DomainError('invalid_input');
    const input = parsed.data;
    return withTransaction(this.#d.db, async (tx) => {
      const t = await this.#liveToken(tx, input.token);
      if (t.kind === 'invite') {
        if (input.patientName === undefined) throw new DomainError('invalid_input', 'patientName');
        const outcome = await this.#checkName(tx, t, input.patientName);
        if (outcome) return outcome;
      }
      const requestSecret = newSecretToken();
      const shortCode = newShortCode(4);
      const req = await tx.query<{ id: string }>(
        `INSERT INTO claim_request (claim_token_id, device_public_key, short_code_hash, request_secret_hash,
                                    privacy_accepted_at, language, whatsapp_optin)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [
          t.id,
          JSON.stringify(input.devicePublicKey),
          hashToken(shortCode),
          hashToken(requestSecret),
          this.#now(),
          input.language,
          input.whatsappOptIn,
        ],
      );
      const requestId = req.rows[0]?.id;
      if (!requestId) throw new Error('claim_request insert returned no id');
      await this.#d.audit.record(tx, {
        clinicId: t.clinic_id,
        caseId: t.case_id,
        type: 'claim.requested',
        details: { kind: t.kind },
      });

      if (t.kind === 'invite') {
        // The right name is the check for an invitation: the first phone is linked now.
        await this.#approve(tx, t, requestId, null);
        const sessionToken = await this.#deliver(tx, requestId);
        return { status: 'linked', sessionToken };
      }
      await tx.query(`UPDATE claim_token SET state = 'pending_approval' WHERE id = $1`, [t.id]);
      return { status: 'pending_approval', requestSecret, shortCode };
    });
  }

  /**
   * What the page needs before showing a screen: invitation (asks for the patient's first
   * name) or QR (shows the short code). POST so a link preview never reaches it; the same
   * 404 for every unusable token (A7).
   */
  /** The channel messages leave through ('fake' in the prototype: nothing is really sent). */
  get channel(): 'fake' | 'sms' | 'whatsapp' {
    return this.#d.notifier.channel;
  }

  async info(token: unknown): Promise<{ kind: 'invite' | 'qr'; clinicName?: string }> {
    if (!isWellFormedToken(token)) throw new DomainError('not_found');
    return withTransaction(this.#d.db, async (tx) => {
      const t = await this.#liveToken(tx, token);
      if (t.kind !== 'invite') return { kind: t.kind };
      // Mauricio (24-dic): the screen names the clinic that designated the person. The
      // patient's name stays hidden until the contact types it.
      const c = await tx.query<{ name: string }>('SELECT name FROM clinic WHERE id = $1', [
        t.clinic_id,
      ]);
      return { kind: t.kind, clinicName: c.rows[0]?.name ?? '' };
    });
  }

  /** The contact says no: the link is cancelled, no more messages, and Admission is told. */
  async decline(token: unknown): Promise<void> {
    if (!isWellFormedToken(token)) throw new DomainError('not_found');
    await withTransaction(this.#d.db, async (tx) => {
      // A link replaced by a resend a moment ago still carries a valid "No": the person
      // pressed it on the screen they were shown, so it must prevail over the resend.
      const t = await this.#liveToken(tx, token, true);
      await this.#close(tx, t, 'declined');
    });
  }

  /** Cancels the invitation and leaves a note for Admission. Failed attempts stay recorded. */
  async #close(tx: Tx, t: TokenRow, kind: 'declined' | 'name_failed'): Promise<void> {
    // Every open link of this person, not just the one that arrived.
    await tx.query(
      `UPDATE claim_token SET state = 'cancelled'
        WHERE contact_id = $1 AND state IN ('issued', 'pending_approval')`,
      [t.contact_id],
    );
    await tx.query(
      `UPDATE claim_request SET state = 'rejected', decided_at = $2
        WHERE state = 'pending' AND claim_token_id IN (SELECT id FROM claim_token WHERE contact_id = $1)`,
      [t.contact_id, this.#now()],
    );
    if (kind === 'declined') {
      await tx.query('UPDATE contact SET declined_at = $2 WHERE id = $1', [
        t.contact_id,
        this.#now(),
      ]);
    }
    await tx.query(
      `INSERT INTO admission_alert (clinic_id, case_id, contact_id, kind) VALUES ($1, $2, $3, $4)`,
      [t.clinic_id, t.case_id, t.contact_id, kind],
    );
    await this.#d.audit.record(tx, {
      clinicId: t.clinic_id,
      caseId: t.case_id,
      type: kind === 'declined' ? 'claim.declined' : 'claim.rejected',
      details: { reason: kind === 'declined' ? 'contact_declined' : 'name_attempts' },
    });
  }

  /** Returns a result when the attempt does not go through, null when the name is right. */
  async #checkName(tx: Tx, t: TokenRow, typed: string): Promise<ClaimRequestResult | null> {
    const key = await this.#caseKey(tx, t.clinic_id, t.case_id);
    const r = await tx.query<{
      first_name_enc: Buffer;
      known_as_enc: Buffer | null;
      name_attempts: number;
    }>(
      `SELECT c.first_name_enc, ct.known_as_enc, t.name_attempts
         FROM claim_token t JOIN patient_case c ON c.id = t.case_id JOIN contact ct ON ct.id = t.contact_id
        WHERE t.id = $1`,
      [t.id],
    );
    const row = r.rows[0];
    if (!row) throw new DomainError('not_found');
    const firstName = decryptField(key, t.case_id, 'first_name', row.first_name_enc);
    const knownAs = row.known_as_enc
      ? decryptField(key, t.case_id, 'known_as', row.known_as_enc)
      : null;
    if (patientNameMatches(typed, firstName, knownAs)) return null;
    const attempts = row.name_attempts + 1;
    await tx.query('UPDATE claim_token SET name_attempts = $2 WHERE id = $1', [t.id, attempts]);
    if (attempts >= CLAIM_POLICY.maxNameAttempts) {
      await this.#close(tx, t, 'name_failed');
      return { status: 'blocked' };
    }
    return { status: 'name_mismatch', attemptsLeft: CLAIM_POLICY.maxNameAttempts - attempts };
  }

  /**
   * Staff approves the phone whose short code they read on its screen. Every
   * other request on the same token is rejected (A2: a photographed QR cannot
   * be approved by mistake).
   */
  async approve(
    clinicId: string,
    staffId: string,
    claimTokenId: string,
    shortCode: string,
  ): Promise<void> {
    const outcome = await withTransaction(
      this.#d.db,
      async (tx): Promise<{ mismatchCase: string } | null> => {
        await this.#assertStaff(tx, clinicId, staffId);
        const t = await tx.query<TokenRow>(
          `SELECT t.id, t.case_id, c.clinic_id, t.contact_id, t.kind, t.state, t.expires_at
           FROM claim_token t JOIN patient_case c ON c.id = t.case_id
          WHERE t.id = $1 AND c.clinic_id = $2 FOR UPDATE OF t`,
          [claimTokenId, clinicId],
        );
        const tok = t.rows[0];
        if (!tok) throw new DomainError('not_found');
        if (tok.state !== 'pending_approval' || tok.expires_at <= this.#now()) {
          throw new DomainError('conflict', 'token not pending');
        }
        const code = shortCode.trim().toUpperCase();
        const r = await tx.query<{ id: string }>(
          `SELECT id FROM claim_request WHERE claim_token_id = $1 AND state = 'pending' AND short_code_hash = $2`,
          [tok.id, hashToken(code)],
        );
        const requestId = r.rows[0]?.id;
        if (!requestId) return { mismatchCase: tok.case_id };
        await this.#approve(tx, tok, requestId, staffId);
        return null;
      },
    );
    if (outcome) {
      // Recorded outside the rolled-back path so failed attempts stay auditable.
      await this.#d.audit.record(this.#d.db, {
        clinicId,
        actorId: staffId,
        caseId: outcome.mismatchCase,
        type: 'claim.rejected',
        details: { reason: 'code_mismatch' },
      });
      throw new DomainError('invalid_input', 'shortCode');
    }
  }

  /** Admission read the note; the alert leaves the console. */
  async markAlertSeen(clinicId: string, staffId: string, alertId: string): Promise<void> {
    await withTransaction(this.#d.db, async (tx) => {
      await this.#assertStaff(tx, clinicId, staffId);
      const r = await tx.query(
        `UPDATE admission_alert SET seen_at = $3, seen_by = $2
          WHERE id = $1 AND clinic_id = $4 AND seen_at IS NULL`,
        [alertId, staffId, this.#now(), clinicId],
      );
      if (r.rowCount !== 1) throw new DomainError('not_found');
    });
  }

  /** The phone polls with POST until approved; the session is handed over once. */
  async poll(requestSecret: unknown): Promise<PollResult> {
    if (!isWellFormedToken(requestSecret)) return { status: 'closed' };
    return withTransaction(this.#d.db, async (tx) => {
      const r = await tx.query<{
        id: string;
        state: string;
        delivered_at: Date | null;
        expires_at: Date;
      }>(
        `SELECT r.id, r.state, r.delivered_at, t.expires_at
           FROM claim_request r JOIN claim_token t ON t.id = r.claim_token_id
          WHERE r.request_secret_hash = $1 FOR UPDATE OF r`,
        [hashToken(requestSecret)],
      );
      const row = r.rows[0];
      if (!row || row.state === 'rejected' || row.delivered_at) return { status: 'closed' };
      if (row.state === 'pending') {
        return row.expires_at > this.#now() ? { status: 'pending_approval' } : { status: 'closed' };
      }
      return { status: 'linked', sessionToken: await this.#deliver(tx, row.id) };
    });
  }

  /** F-03: promote a secondary contact; action notices and the bell follow the primary. */
  async promoteToPrimary(clinicId: string, staffId: string, contactId: string): Promise<void> {
    await withTransaction(this.#d.db, async (tx) => {
      await this.#assertStaff(tx, clinicId, staffId);
      const r = await tx.query<{ case_id: string; role: string }>(
        `SELECT ct.case_id, ct.role FROM contact ct JOIN patient_case c ON c.id = ct.case_id
          WHERE ct.id = $1 AND c.clinic_id = $2 AND ct.removed_at IS NULL FOR UPDATE OF ct`,
        [contactId, clinicId],
      );
      const row = r.rows[0];
      if (!row) throw new DomainError('not_found');
      if (row.role === 'primary') return;
      await tx.query(
        `UPDATE contact SET role = 'secondary' WHERE case_id = $1 AND role = 'primary' AND removed_at IS NULL`,
        [row.case_id],
      );
      await tx.query(`UPDATE contact SET role = 'primary' WHERE id = $1`, [contactId]);
      await this.#d.audit.record(tx, {
        clinicId,
        actorId: staffId,
        caseId: row.case_id,
        type: 'contact.promoted',
      });
    });
  }

  /** A5: the desk revokes a lost phone. */
  async revokeDevice(clinicId: string, staffId: string, deviceId: string): Promise<void> {
    await withTransaction(this.#d.db, async (tx) => {
      await this.#assertStaff(tx, clinicId, staffId);
      const r = await tx.query<{ case_id: string }>(
        `UPDATE device d SET revoked_at = $3
           FROM companion_access a, contact ct, patient_case c
          WHERE d.id = $1 AND a.id = d.access_id AND ct.id = a.contact_id AND c.id = ct.case_id
            AND c.clinic_id = $2 AND d.revoked_at IS NULL
        RETURNING c.id AS case_id`,
        [deviceId, clinicId, this.#now()],
      );
      const row = r.rows[0];
      if (!row) throw new DomainError('not_found');
      await this.#d.audit.record(tx, {
        clinicId,
        actorId: staffId,
        caseId: row.case_id,
        type: 'device.revoked',
      });
    });
  }

  async #issue(
    tx: Tx,
    clinicId: string,
    staffId: string,
    contactId: string,
    kind: 'qr' | 'invite',
  ): Promise<{ token: string; tokenId: string; expiresAt: Date }> {
    await this.#assertStaff(tx, clinicId, staffId);
    const r = await tx.query<{
      case_id: string;
      authorized: boolean;
      state: string;
      declined_at: Date | null;
    }>(
      `SELECT ct.case_id, c.state, ct.declined_at,
              EXISTS (SELECT 1 FROM patient_authorization a WHERE a.case_id = c.id AND a.revoked_at IS NULL) AS authorized
         FROM contact ct JOIN patient_case c ON c.id = ct.case_id
        WHERE ct.id = $1 AND c.clinic_id = $2 AND ct.removed_at IS NULL FOR UPDATE OF ct`,
      [contactId, clinicId],
    );
    const row = r.rows[0];
    if (!row) throw new DomainError('not_found');
    // F-01: no QR or invitation without a recorded authorisation.
    if (!row.authorized) throw new DomainError('no_authorization');
    if (row.state !== 'open') throw new DomainError('conflict', 'case not open');
    // A "No" is final for this person in this case: no new link or QR, whoever asks. Taking it
    // up again needs a new decision by the patient (open item of ADR 0010).
    if (row.declined_at) throw new DomainError('conflict', 'contact declined');
    await tx.query(
      `UPDATE claim_token SET state = 'cancelled'
        WHERE contact_id = $1 AND state IN ('issued', 'pending_approval')`,
      [contactId],
    );
    await tx.query(
      `UPDATE claim_request SET state = 'rejected', decided_at = $2
        WHERE state = 'pending' AND claim_token_id IN (SELECT id FROM claim_token WHERE contact_id = $1)`,
      [contactId, this.#now()],
    );
    const token = newSecretToken();
    const minutes = kind === 'qr' ? CLAIM_POLICY.qrMinutes : CLAIM_POLICY.inviteMinutes;
    const expiresAt = new Date(this.#now().getTime() + minutes * 60_000);
    const ins = await tx.query<{ id: string }>(
      `INSERT INTO claim_token (case_id, contact_id, kind, token_hash, expires_at) VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [row.case_id, contactId, kind, hashToken(token), expiresAt],
    );
    const tokenId = ins.rows[0]?.id;
    if (!tokenId) throw new Error('claim token insert returned no id');
    await this.#d.audit.record(tx, {
      clinicId,
      actorId: staffId,
      caseId: row.case_id,
      type: 'claim.issued',
      details: { kind },
    });
    return { token, tokenId, expiresAt };
  }

  async #liveToken(tx: Tx, token: string, allowSuperseded = false): Promise<TokenRow> {
    // Lock order everywhere: the contact first, then its tokens (as #issue does). That
    // serialises "send a new link" with "No" and avoids a deadlock between them.
    const owner = await tx.query<{ contact_id: string }>(
      'SELECT contact_id FROM claim_token WHERE token_hash = $1',
      [hashToken(token)],
    );
    const contactId = owner.rows[0]?.contact_id;
    if (contactId) await tx.query('SELECT 1 FROM contact WHERE id = $1 FOR UPDATE', [contactId]);
    const r = await tx.query<
      TokenRow & { authorized: boolean; contact_active: boolean; declined: boolean }
    >(
      `SELECT t.id, t.case_id, c.clinic_id, t.contact_id, t.kind, t.state, t.expires_at,
              EXISTS (SELECT 1 FROM patient_authorization a WHERE a.case_id = c.id AND a.revoked_at IS NULL) AS authorized,
              (ct.removed_at IS NULL) AS contact_active,
              (ct.declined_at IS NOT NULL) AS declined
         FROM claim_token t
         JOIN patient_case c ON c.id = t.case_id
         JOIN contact ct ON ct.id = t.contact_id
        WHERE t.token_hash = $1 FOR UPDATE OF t`,
      [hashToken(token)],
    );
    const t = r.rows[0];
    const usable =
      t !== undefined &&
      (t.state === 'issued' ||
        (allowSuperseded && t.state === 'cancelled') ||
        (t.state === 'pending_approval' && t.kind === 'qr')) &&
      t.expires_at > this.#now() &&
      t.authorized &&
      t.contact_active &&
      !t.declined; // a "No" outlives any link that was still around
    // One answer for every failure: no oracle on which tokens exist (A7).
    if (!usable) throw new DomainError('not_found');
    return t;
  }

  async #approve(tx: Tx, t: TokenRow, requestId: string, staffId: string | null): Promise<void> {
    const devices = await tx.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM device d JOIN companion_access a ON a.id = d.access_id
        WHERE a.contact_id = $1 AND a.revoked_at IS NULL AND d.revoked_at IS NULL`,
      [t.contact_id],
    );
    if ((devices.rows[0]?.n ?? 0) >= CLAIM_POLICY.maxDevicesPerContact) {
      throw new DomainError('conflict', 'device limit');
    }
    await tx.query(
      `UPDATE claim_request SET state = 'approved', decided_at = $2, decided_by = $3 WHERE id = $1`,
      [requestId, this.#now(), staffId],
    );
    await tx.query(
      `UPDATE claim_request SET state = 'rejected', decided_at = $3
        WHERE claim_token_id = $1 AND id <> $2 AND state = 'pending'`,
      [t.id, requestId, this.#now()],
    );
    await tx.query(`UPDATE claim_token SET state = 'used' WHERE id = $1`, [t.id]);
    await this.#d.audit.record(tx, {
      clinicId: t.clinic_id,
      ...(staffId ? { actorId: staffId } : {}),
      caseId: t.case_id,
      type: 'claim.approved',
      details: { kind: t.kind },
    });
  }

  /** Creates the device session exactly once and returns its secret. */
  async #deliver(tx: Tx, requestId: string): Promise<string> {
    const r = await tx.query<{
      contact_id: string;
      case_id: string;
      clinic_id: string;
      device_public_key: string;
      language: Language;
      whatsapp_optin: boolean;
      privacy_accepted_at: Date;
    }>(
      `SELECT t.contact_id, t.case_id, c.clinic_id, r.device_public_key, r.language, r.whatsapp_optin, r.privacy_accepted_at
         FROM claim_request r JOIN claim_token t ON t.id = r.claim_token_id JOIN patient_case c ON c.id = t.case_id
        WHERE r.id = $1 AND r.state = 'approved' AND r.delivered_at IS NULL`,
      [requestId],
    );
    const row = r.rows[0];
    if (!row) throw new DomainError('conflict', 'already delivered');
    await tx.query(
      `UPDATE contact SET companion_consent_at = COALESCE(companion_consent_at, $2), language = $3,
              whatsapp_optin_at = CASE WHEN $4 THEN COALESCE(whatsapp_optin_at, $2) ELSE whatsapp_optin_at END
        WHERE id = $1`,
      [row.contact_id, row.privacy_accepted_at, row.language, row.whatsapp_optin],
    );
    let access = await tx.query<{ id: string }>(
      'SELECT id FROM companion_access WHERE contact_id = $1 AND revoked_at IS NULL',
      [row.contact_id],
    );
    if (!access.rows[0]) {
      access = await tx.query<{ id: string }>(
        'INSERT INTO companion_access (contact_id) VALUES ($1) RETURNING id',
        [row.contact_id],
      );
      await this.#d.audit.record(tx, {
        clinicId: row.clinic_id,
        caseId: row.case_id,
        type: 'access.granted',
      });
    }
    const accessId = access.rows[0]?.id;
    if (!accessId) throw new Error('companion_access missing');
    const sessionToken = newSecretToken();
    await tx.query(
      'INSERT INTO device (access_id, public_key, session_hash, last_seen_at) VALUES ($1, $2, $3, $4)',
      [accessId, row.device_public_key, hashToken(sessionToken), this.#now()],
    );
    await tx.query('UPDATE claim_request SET delivered_at = $2 WHERE id = $1', [
      requestId,
      this.#now(),
    ]);
    return sessionToken;
  }

  async #caseKey(tx: Tx, clinicId: string, caseId: string): Promise<Buffer> {
    const r = await tx.query<{ key_version: number; wrapped_key: Buffer }>(
      'SELECT key_version, wrapped_key FROM case_key WHERE case_id = $1',
      [caseId],
    );
    const row = r.rows[0];
    if (!row) throw new DomainError('not_found');
    return this.#d.keys.unwrapCaseKey(clinicId, caseId, row.key_version, row.wrapped_key);
  }

  async #assertStaff(tx: Tx, clinicId: string, staffId: string): Promise<void> {
    const r = await tx.query(
      'SELECT 1 FROM staff_user WHERE id = $1 AND clinic_id = $2 AND active',
      [staffId, clinicId],
    );
    if (r.rowCount !== 1) throw new DomainError('forbidden');
  }
}
