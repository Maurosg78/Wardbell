import { z } from 'zod';
import type { CreateCaseInput } from '../cases/case-service.js';

/**
 * Where a case's basic data can come from (D-001, D-030, Q-28).
 *
 * The pilot runs WITHOUT any connection to a clinic's system: Admission types
 * the data in. This module only prepares the seam so that, in phase 2 and if a
 * clinic exposes HL7 v2 or FHIR, the same case-creation path can be fed from
 * there. Nothing here connects to anything.
 *
 * Rules that hold for every source:
 * - Data minimisation: only a first name, the initial of the family name and
 *   phone numbers can come in. Diagnosis, procedure, allergies, dates of birth,
 *   addresses and identifiers are never read, even if the message carries them.
 * - A draft is never a case. Admission always confirms it, chooses who is the
 *   primary contact, and the patient's own authorisation is still captured by
 *   WardBell (D-018, F-01). An external system cannot grant it.
 */
export const AdmissionDraft = z
  .object({
    firstName: z.string().trim().min(1).max(40),
    lastInitial: z
      .string()
      .trim()
      .regex(/^\p{Lu}$/u),
    /** Numbers found in the source. Roles are chosen by Admission, not guessed. */
    phones: z
      .array(z.string().regex(/^\+[1-9]\d{7,14}$/))
      .max(3)
      .default([]),
  })
  .strict();
export type AdmissionDraft = z.infer<typeof AdmissionDraft>;

/** A source of drafts. Implemented by the HL7 v2 and FHIR mappers when a clinic allows it. */
export type AdmissionSource = Readonly<{
  kind: 'hl7v2' | 'fhir';
}>;

export type AdmissionConfirmation = Readonly<{
  /** Phone numbers Admission kept, in order; the first is the primary contact. */
  contacts: readonly { phone: string; language: 'es' | 'en' }[];
  authorization: { grantedBy: string; textVersion: string };
}>;

/**
 * Turns a draft plus what Admission confirmed into the exact input of the manual
 * path. The result is validated again by `CaseService.createCase`.
 */
export function toCreateCaseInput(
  draftRaw: unknown,
  confirmation: AdmissionConfirmation,
): Omit<CreateCaseInput, 'clinicId' | 'staffId'> {
  const draft = AdmissionDraft.parse(draftRaw);
  return {
    firstName: draft.firstName,
    lastInitial: draft.lastInitial,
    authorization: confirmation.authorization,
    contacts: confirmation.contacts.map((c, i) => ({
      phone: c.phone,
      role: i === 0 ? ('primary' as const) : ('secondary' as const),
      language: c.language,
    })),
  };
}

/** Spanish and international numbers, as they appear in clinic systems, to E.164. */
export function toE164(raw: string, defaultCountry = '34'): string | null {
  const digits = raw.replace(/[\s().-]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(digits)) return digits;
  if (/^00[1-9]\d{7,14}$/.test(digits)) return `+${digits.slice(2)}`;
  if (/^[6789]\d{8}$/.test(digits) && defaultCountry === '34') return `+34${digits}`;
  return null;
}
