import { describe, expect, it } from 'vitest';
import { patientNameMatches } from '../src/claims/name-match.js';

describe('first-name check for an invitation (ADR 0010, provisional)', () => {
  it.each([
    ['jose', 'José', null],
    ['  JOSÉ  ', 'José', null],
    ['Jose-Luis', 'José Luis', null],
    ['Carmen', 'María del Carmen', null],
    ['Carmen García', 'Carmen', null],
    ['Franciso', 'Francisco', null],
    ['Fracnisco', 'Francisco', null],
    ['Paco', 'Francisco', 'Paco'],
    ['  paco ', 'Francisco', 'Paco'],
    ['Zoë', 'Zoe', null],
  ])('accepts %j for %j (known as %j)', (typed, name, knownAs) => {
    expect(patientNameMatches(typed, name, knownAs)).toBe(true);
  });

  it.each([
    ['Ada', 'Ana', null], // one letter off in a short name could be another person
    ['Luis', 'Carmen', null],
    ['Paco', 'Francisco', null], // only valid when the patient said so
    ['', 'Ana', null],
    ['   ', 'Ana', null],
    ['de la', 'María de la Paz', null], // particles alone are not a name
    ['García', 'Carmen', null], // a surname alone is not the first name
    ['Mario', 'Marta', null], // two letters off
  ] as [string, string, string | null][])(
    'rejects %j for %j (known as %j)',
    (typed, name, knownAs) => {
      expect(patientNameMatches(typed, name, knownAs)).toBe(false);
    },
  );
});
