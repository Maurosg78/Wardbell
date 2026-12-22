import { describe, expect, it } from 'vitest';
import { CreateCaseInput } from '../src/cases/case-service.js';
import { toCreateCaseInput, toE164 } from '../src/intake/admission-draft.js';
import { draftFromFhir } from '../src/intake/fhir.js';
import { draftFromHl7v2 } from '../src/intake/hl7v2.js';

// Invented messages: no real person, number or clinic.
const HL7 = [
  'MSH|^~\\&|HIS_FICTICIO|CLINICA_FICTICIA|WARDBELL|WB|20261222090000||ADT^A01^ADT_A01|MSG0001|P|2.5',
  'EVN|A01|20261222090000',
  'PID|1||12345678Z^^^HIS||Ñandú^Lucía^María||19700101|F|||Calle Falsa 1^^Valencia||600000501~+34 600 000 502|961111111',
  'NK1|1|Ñandú^Pedro|SPO|||600 000 503',
  'PV1|1|O|CMA^^^|||||||CIR',
  'DG1|1||K40.9^Hernia inguinal',
].join('\r');

describe('HL7 v2 admission mapper (prepared, not connected)', () => {
  it('reads only the name and the phones, and nothing clinical', () => {
    const draft = draftFromHl7v2(HL7);
    expect(draft).toEqual({
      firstName: 'Lucía',
      lastInitial: 'Ñ',
      phones: ['+34600000501', '+34600000502', '+34961111111'],
    });
    const text = JSON.stringify(draft);
    for (const leak of ['12345678Z', 'Hernia', 'Calle Falsa', '1970', 'CIR', 'Pedro']) {
      expect(text).not.toContain(leak);
    }
  });

  it('refuses other messages and malformed input', () => {
    expect(() => draftFromHl7v2(HL7.replace('ADT^A01', 'ORU^R01'))).toThrow(/not an admission/);
    expect(() => draftFromHl7v2('PID|1')).toThrow(/MSH/);
    expect(() => draftFromHl7v2(HL7.replace(/\rPID[^\r]*/, ''))).toThrow(/PID/);
    expect(() => draftFromHl7v2(HL7.replace('Ñandú^Lucía^María', ''))).toThrow();
  });

  it('keeps at most three phones', () => {
    const many = HL7.replace('961111111', '961111111~962222222~963333333');
    expect(draftFromHl7v2(many).phones).toHaveLength(3);
  });
});

describe('FHIR admission mapper (prepared, not connected)', () => {
  const patient = {
    resourceType: 'Patient',
    id: 'fake-1',
    identifier: [{ system: 'urn:fake', value: '12345678Z' }],
    birthDate: '1970-01-01',
    name: [{ family: 'ñandú', given: ['Lucía', 'María'] }],
    telecom: [
      { system: 'phone', value: '600 000 501' },
      { system: 'email', value: 'lucia@example.invalid' },
    ],
    address: [{ line: ['Calle Falsa 1'] }],
  };
  const related = [
    { resourceType: 'RelatedPerson', telecom: [{ system: 'phone', value: '+34600000503' }] },
  ];

  it('reads only the name and the phones, and nothing else', () => {
    const draft = draftFromFhir(patient, related);
    expect(draft).toEqual({
      firstName: 'Lucía',
      lastInitial: 'Ñ',
      phones: ['+34600000501', '+34600000503'],
    });
    const text = JSON.stringify(draft);
    for (const leak of ['12345678Z', 'lucia@', 'Calle Falsa', '1970', 'María']) {
      expect(text).not.toContain(leak);
    }
  });

  it('refuses a resource that is not a patient with a name', () => {
    expect(() => draftFromFhir({ resourceType: 'Observation' })).toThrow();
    expect(() => draftFromFhir({ resourceType: 'Patient', name: [] })).toThrow();
    expect(() => draftFromFhir(patient, [{ resourceType: 'Condition' }])).toThrow();
  });
});

describe('a draft is never a case', () => {
  it('needs Admission to choose the contacts and the patient authorisation', () => {
    const draft = draftFromHl7v2(HL7);
    const input = toCreateCaseInput(draft, {
      contacts: [
        { phone: '+34600000501', language: 'es' },
        { phone: '+34600000502', language: 'en' },
      ],
      authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
    });
    expect(input.contacts.map((c) => c.role)).toEqual(['primary', 'secondary']);
    expect(
      CreateCaseInput.safeParse({
        ...input,
        clinicId: crypto.randomUUID(),
        staffId: crypto.randomUUID(),
      }).success,
    ).toBe(true);
    // The draft alone carries no role and no authorisation.
    expect(draft).not.toHaveProperty('authorization');
    expect(draft).not.toHaveProperty('contacts');
  });

  it('rejects a draft with extra fields', () => {
    expect(() =>
      toCreateCaseInput(
        { firstName: 'A', lastInitial: 'B', phones: [], diagnosis: 'x' },
        { contacts: [], authorization: { grantedBy: 'P', textVersion: 'v0.1' } },
      ),
    ).toThrow();
  });

  it('normalises phones and drops what is not a phone', () => {
    expect(toE164('961 11 11 11')).toBe('+34961111111');
    expect(toE164('0044 7700 900123')).toBe('+447700900123');
    expect(toE164('12345')).toBeNull();
    expect(toE164('')).toBeNull();
  });
});
