import { describe, expect, it } from 'vitest';
import { hashPassword, passwordProblem, verifyPassword } from '../src/staff/password.js';

// Invented passwords only.
describe('password hashing (ADR 0006)', () => {
  it('verifies the right password and rejects any other', async () => {
    const h = await hashPassword('correcto-caballo-bateria');
    expect(h.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('correcto-caballo-bateria', h)).toBe(true);
    expect(await verifyPassword('correcto-caballo-bateriA', h)).toBe(false);
    expect(await verifyPassword('', h)).toBe(false);
  });

  it('uses a different salt each time and never stores the password', async () => {
    const a = await hashPassword('correcto-caballo-bateria');
    const b = await hashPassword('correcto-caballo-bateria');
    expect(a).not.toBe(b);
    expect(a).not.toContain('correcto');
  });

  it('refuses malformed stored values instead of throwing', async () => {
    for (const bad of ['', 'x', 'scrypt$1$2$3$4', 'bcrypt$a$b$c$d$e', 'scrypt$0$8$1$AAAA$AAAA']) {
      expect(await verifyPassword('anything-long-enough', bad)).toBe(false);
    }
  });
});

describe('password policy', () => {
  it.each([
    ['short', 'too_short'],
    ['a'.repeat(129), 'too_long'],
    ['ana.prueba-2026', 'contains_username'],
    ['passwordpassword', 'too_common'],
    ['aaaaaaaaaaaaaaaa', 'too_repetitive'],
  ])('rejects %s', (pw, why) => {
    expect(passwordProblem(pw, 'ana.prueba')).toBe(why);
  });

  it('accepts a long passphrase with no composition rules', () => {
    expect(passwordProblem('correcto caballo bateria', 'ana.prueba')).toBeNull();
    expect(passwordProblem(42, 'ana.prueba')).toBe('type');
  });
});
