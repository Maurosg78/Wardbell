import { z } from 'zod';
import { AdmissionDraft, toE164 } from './admission-draft.js';

/**
 * Reads ONLY the name of a FHIR R4 Patient and the phone numbers of the Patient
 * and its RelatedPerson resources. Everything else (identifiers, birth date,
 * address, conditions, encounters) is ignored on purpose. Not connected to any
 * system; tested with invented resources. SCOPE: a narrow reader, not an
 * interoperable connector validated against any FHIR server or profile.
 */
const ContactPoint = z.object({ system: z.string().optional(), value: z.string().optional() });
const PatientResource = z.object({
  resourceType: z.literal('Patient'),
  name: z
    .array(z.object({ family: z.string().optional(), given: z.array(z.string()).optional() }))
    .min(1),
  telecom: z.array(ContactPoint).optional(),
});
const RelatedPersonResource = z.object({
  resourceType: z.literal('RelatedPerson'),
  telecom: z.array(ContactPoint).optional(),
});

function phonesOf(telecom: z.infer<typeof ContactPoint>[] | undefined): string[] {
  return (telecom ?? [])
    .filter((t) => t.system === 'phone')
    .map((t) => toE164(t.value ?? ''))
    .filter((p): p is string => p !== null);
}

export function draftFromFhir(patientRaw: unknown, relatedRaw: unknown[] = []): AdmissionDraft {
  const patient = PatientResource.parse(patientRaw);
  const name = patient.name[0];
  const related = relatedRaw.map((r) => RelatedPersonResource.parse(r));
  const phones = new Set([
    ...phonesOf(patient.telecom),
    ...related.flatMap((r) => phonesOf(r.telecom)),
  ]);
  return AdmissionDraft.parse({
    firstName: (name?.given?.[0] ?? '').trim(),
    lastInitial: (name?.family ?? '').trim().charAt(0).toLocaleUpperCase('es'),
    phones: [...phones].slice(0, 3),
  });
}
