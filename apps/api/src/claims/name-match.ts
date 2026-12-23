/**
 * Compares what a contact typed with the patient's first name (PROVISIONAL rules,
 * pending the DPO). It tolerates what a person gets wrong without meaning to: accents,
 * capitals, spaces and hyphens, one part of a compound name, a surname added, a single
 * wrong letter in a longer name, and the name the patient asked to be known by.
 * It never says how close the attempt was.
 */
const PARTICLES: ReadonlySet<string> = new Set([
  'de',
  'del',
  'la',
  'las',
  'los',
  'y',
  'e',
  'da',
  'do',
]);

/** Names shorter than this must match exactly: a single letter off could be another person. */
export const FUZZY_MIN_LENGTH = 5;

export function nameTokens(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((t) => t.length > 0 && !PARTICLES.has(t));
}

/** True when `a` and `b` differ by at most one insertion, deletion, substitution or swap. */
function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a.charAt(i) === b.charAt(i)) i += 1;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // one letter off
    return (
      a.charAt(i) === b.charAt(i + 1) &&
      a.charAt(i + 1) === b.charAt(i) &&
      a.slice(i + 2) === b.slice(i + 2)
    ); // two neighbouring letters swapped
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function same(a: string, b: string): boolean {
  if (a === b) return true;
  return a.length >= FUZZY_MIN_LENGTH && b.length >= FUZZY_MIN_LENGTH && withinOneEdit(a, b);
}

/** True when some part of `typed` is some part of the patient's name or known-as name. */
export function patientNameMatches(
  typed: string,
  patientFirstName: string,
  knownAs?: string | null,
): boolean {
  const wanted = [...nameTokens(patientFirstName), ...nameTokens(knownAs ?? '')];
  return nameTokens(typed).some((t) => wanted.some((w) => same(t, w)));
}
