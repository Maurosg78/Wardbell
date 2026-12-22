import { describe, expect, it } from 'vitest';
import { LocalKeyService, decryptField, encryptField } from '../src/crypto/key-service.js';
import {
  hashToken,
  isWellFormedToken,
  newSecretToken,
  newShortCode,
} from '../src/crypto/tokens.js';
import { testKey } from './helpers.js';

const clinic = '11111111-1111-4111-8111-111111111111';
const otherClinic = '22222222-2222-4222-8222-222222222222';
const caseA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const caseB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('LocalKeyService', () => {
  const ks = new LocalKeyService(testKey());

  it('wraps and unwraps a case key', () => {
    const { dataKey, wrappedKey } = ks.newCaseKey(clinic, caseA);
    expect(wrappedKey.equals(dataKey)).toBe(false);
    expect(ks.unwrapCaseKey(clinic, caseA, 1, wrappedKey).equals(dataKey)).toBe(true);
  });

  it('cannot unwrap with another clinic or another case', () => {
    const { wrappedKey } = ks.newCaseKey(clinic, caseA);
    expect(() => ks.unwrapCaseKey(otherClinic, caseA, 1, wrappedKey)).toThrow();
    expect(() => ks.unwrapCaseKey(clinic, caseB, 1, wrappedKey)).toThrow();
  });

  it('rejects unknown key versions and malformed ciphertext', () => {
    const { wrappedKey } = ks.newCaseKey(clinic, caseA);
    expect(() => ks.unwrapCaseKey(clinic, caseA, 2, wrappedKey)).toThrow(/version/);
    expect(() => ks.unwrapCaseKey(clinic, caseA, 1, Buffer.from([1, 2, 3]))).toThrow(/format/);
  });

  it('a different master key cannot unwrap (models key destruction)', () => {
    const { wrappedKey } = ks.newCaseKey(clinic, caseA);
    const other = new LocalKeyService(testKey());
    expect(() => other.unwrapCaseKey(clinic, caseA, 1, wrappedKey)).toThrow();
  });

  it('requires a 32-byte master key', () => {
    expect(() => new LocalKeyService(Buffer.alloc(16))).toThrow(/32 bytes/);
  });
});

describe('field encryption', () => {
  const dataKey = testKey();

  it('round-trips unicode values and uses a fresh IV each time', () => {
    const a = encryptField(dataKey, caseA, 'first_name', 'María José');
    const b = encryptField(dataKey, caseA, 'first_name', 'María José');
    expect(a.equals(b)).toBe(false);
    expect(decryptField(dataKey, caseA, 'first_name', a)).toBe('María José');
  });

  it('binds ciphertext to its case and column', () => {
    const sealed = encryptField(dataKey, caseA, 'first_name', 'Lucía');
    expect(() => decryptField(dataKey, caseB, 'first_name', sealed)).toThrow();
    expect(() => decryptField(dataKey, caseA, 'phone', sealed)).toThrow();
  });

  it('detects tampering', () => {
    const sealed = encryptField(dataKey, caseA, 'phone', '+34600000001');
    sealed[sealed.length - 1]! ^= 0xff;
    expect(() => decryptField(dataKey, caseA, 'phone', sealed)).toThrow();
  });
});

describe('tokens', () => {
  it('creates unique well-formed 256-bit tokens', () => {
    const t = new Set(Array.from({ length: 1000 }, newSecretToken));
    expect(t.size).toBe(1000);
    for (const v of t) expect(isWellFormedToken(v)).toBe(true);
  });

  it('hashes to 32 bytes deterministically', () => {
    const t = newSecretToken();
    expect(hashToken(t)).toHaveLength(32);
    expect(hashToken(t).equals(hashToken(t))).toBe(true);
  });

  it('rejects malformed tokens', () => {
    for (const bad of [undefined, 42, '', 'short', 'x'.repeat(43) + '=', 'a b'.repeat(15)]) {
      expect(isWellFormedToken(bad)).toBe(false);
    }
  });

  it('short codes avoid ambiguous characters', () => {
    for (let i = 0; i < 500; i++) expect(newShortCode()).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    expect(newShortCode(6)).toHaveLength(6);
  });
});
