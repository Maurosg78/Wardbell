import { createHash, randomBytes, randomInt } from 'node:crypto';

/**
 * Bearer secrets (claim tokens, device sessions). 256 bits from the CSPRNG,
 * base64url. Only the SHA-256 hash is ever stored (TECHNICAL_FRAMEWORK_ES §6).
 * Lookups are by hash, so no secret is compared byte by byte in application code.
 */
export function newSecretToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest();
}

/** Accepts only strings that could have come from newSecretToken. */
export function isWellFormedToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
}

// No 0/O/1/I, to avoid reading mistakes between the phone and the tablet.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newShortCode(length = 4): string {
  let out = '';
  for (let i = 0; i < length; i++) out += CODE_ALPHABET.charAt(randomInt(CODE_ALPHABET.length));
  return out;
}
