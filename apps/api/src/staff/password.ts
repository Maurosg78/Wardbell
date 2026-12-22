import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain-errors.js';

/**
 * Password hashing for staff sign-in (ADR 0006, PROVISIONAL).
 * scrypt from node:crypto, per-password random salt, constant-time compare.
 * Stored form: scrypt$N$r$p$<salt b64>$<hash b64>. The parameters travel with
 * the hash so they can be raised later without breaking old hashes.
 */
const N = 2 ** 15;
const R = 8;
const P = 1;
const KEY_LEN = 64;
const MAX_MEM = 128 * N * R * 2;

/**
 * Bounds the costly hash (each run takes ~32 MiB and a CPU thread): at most
 * `max` run at once, at most `maxQueue` wait, and anything beyond that is
 * refused at once with DomainError('busy') (HTTP 503) instead of piling up.
 * Per-address rate limits in the HTTP layer sit in front of this.
 */
export class ScryptLimiter {
  readonly #max: number;
  readonly #maxQueue: number;
  readonly #waiting: (() => void)[] = [];
  #running = 0;

  constructor(max: number, maxQueue: number) {
    this.#max = max;
    this.#maxQueue = maxQueue;
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.#running >= this.#max) {
      if (this.#waiting.length >= this.#maxQueue) throw new DomainError('busy');
      await new Promise<void>((go) => this.#waiting.push(go));
    } else {
      this.#running += 1;
    }
    try {
      return await fn();
    } finally {
      const next = this.#waiting.shift();
      if (next) next();
      else this.#running -= 1;
    }
  }
}

let limiter = new ScryptLimiter(4, 32);
/** For configuration and tests. */
export function setScryptLimits(max: number, maxQueue: number): void {
  limiter = new ScryptLimiter(max, maxQueue);
}

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return limiter.run(() => deriveNow(password, salt, n, r, p));
}

function deriveNow(
  password: string,
  salt: Buffer,
  n: number,
  r: number,
  p: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      KEY_LEN,
      { N: n, r, p, maxmem: Math.max(MAX_MEM, 128 * n * r * 2) },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return `scrypt$${String(N)}$${String(R)}$${String(P)}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [n, r, p] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  if (![n, r, p].every((x) => Number.isInteger(x) && x > 0 && x <= 2 ** 20)) return false;
  const salt = Buffer.from(parts[4] ?? '', 'base64');
  const expected = Buffer.from(parts[5] ?? '', 'base64');
  if (salt.length < 8 || expected.length !== KEY_LEN) return false;
  const actual = await derive(password, salt, n, r, p);
  return timingSafeEqual(actual, expected);
}

/** A fixed valid hash so an unknown user costs the same time as a known one. */
let dummy: Promise<string> | undefined;
export function dummyHash(): Promise<string> {
  dummy ??= hashPassword('not-a-real-password-for-timing-only');
  return dummy;
}

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
const COMMON = new Set([
  'passwordpassword',
  'password1234',
  '123456789012',
  'qwertyuiop12',
  'wardbell12345',
  'contrasena123',
  'contraseña123',
]);

/** Length-first policy (NIST SP 800-63B style): no composition rules, no expiry. */
export function passwordProblem(password: unknown, username: string): string | null {
  if (typeof password !== 'string') return 'type';
  if (password.length < PASSWORD_MIN) return 'too_short';
  if (password.length > PASSWORD_MAX) return 'too_long';
  const lower = password.toLowerCase();
  if (lower.includes(username.toLowerCase())) return 'contains_username';
  if (COMMON.has(lower)) return 'too_common';
  if (new Set(password).size < 5) return 'too_repetitive';
  return null;
}
