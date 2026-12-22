import { AdmissionDraft, toE164 } from './admission-draft.js';

/**
 * Reads ONLY the PID name and the telephone numbers of PID and NK1 from an HL7 v2
 * admission message (ADT^A01 or ADT^A04). Every other segment and field is
 * ignored on purpose (data minimisation). Not connected to any system; tested
 * with invented messages.
 *
 * SCOPE: these are narrow readers written against invented examples. They are
 * NOT interoperable connectors validated against any clinical system. For
 * instance, the phone is taken from the first XTN component as the examples
 * show; real systems may place it elsewhere (XTN-1 vs XTN-12, other
 * separators, repeated fields, escapes). Each real interface needs its own
 * profile and tests with the clinic's own message samples before any use. Escapes and repetitions beyond what is needed are
 * out of scope until a clinic shows its real interface.
 */
const ADMISSION_EVENTS = new Set(['ADT^A01', 'ADT^A04']);

export function draftFromHl7v2(message: string): AdmissionDraft {
  const segments = message
    .split(/\r\n|\r|\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const msh = segments.find((s) => s.startsWith('MSH'));
  if (!msh || msh.length < 8) throw new Error('hl7v2: missing MSH');
  const fieldSep = msh.charAt(3);
  const compSep = msh.charAt(4);
  const mshFields = msh.split(fieldSep);
  // MSH-1 is the separator itself, so MSH-9 sits at index 8.
  const eventType = (mshFields.at(8) ?? '').split(compSep).slice(0, 2).join('^');
  if (!ADMISSION_EVENTS.has(eventType)) throw new Error('hl7v2: not an admission message');

  const pid = segments.find((s) => s.startsWith(`PID${fieldSep}`));
  if (!pid) throw new Error('hl7v2: missing PID');
  const pidFields = pid.split(fieldSep);
  // PID-5 = family^given
  const name = (pidFields.at(5) ?? '').split(compSep);
  const family = (name.at(0) ?? '').trim();
  const given = (name.at(1) ?? '').trim();

  const phones = new Set<string>();
  const collect = (value: string | undefined): void => {
    // XTN repetitions use "~"; the number is the first component.
    for (const rep of (value ?? '').split('~')) {
      const e164 = toE164(rep.split(compSep).at(0) ?? '');
      if (e164) phones.add(e164);
    }
  };
  collect(pidFields.at(13)); // PID-13 home phone
  collect(pidFields.at(14)); // PID-14 business phone
  for (const nk1 of segments.filter((s) => s.startsWith(`NK1${fieldSep}`))) {
    collect(nk1.split(fieldSep).at(5)); // NK1-5 phone
  }

  return AdmissionDraft.parse({
    firstName: given,
    lastInitial: family.charAt(0).toLocaleUpperCase('es'),
    phones: [...phones].slice(0, 3),
  });
}
