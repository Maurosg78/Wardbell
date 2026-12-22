import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Envelope encryption for case data (TECHNICAL_FRAMEWORK_ES §3 and §5.3).
 *
 * Each case gets a random 256-bit data key. The data key is stored only in
 * wrapped form (encrypted with the clinic key). Destroying the wrapped key makes
 * every encrypted field of the case unreadable, including in backups.
 *
 * PROVISIONAL (DEVELOPMENT_PLAN §2): the real key manager is chosen after the
 * security review. `LocalKeyService` exists for invented data only.
 */
export interface KeyService {
  readonly keyVersion: number;
  newCaseKey(clinicId: string, caseId: string): { dataKey: Buffer; wrappedKey: Buffer };
  unwrapCaseKey(clinicId: string, caseId: string, keyVersion: number, wrappedKey: Buffer): Buffer;
}

const ALG = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;
const FORMAT_V1 = 1;

function seal(key: Buffer, plaintext: Buffer, aad: string): Buffer {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALG, key, iv, { authTagLength: TAG_LEN });
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([Buffer.from([FORMAT_V1]), iv, cipher.getAuthTag(), ct]);
}

function open(key: Buffer, sealed: Buffer, aad: string): Buffer {
  if (sealed.length < 1 + IV_LEN + TAG_LEN || sealed[0] !== FORMAT_V1) {
    throw new Error('Unsupported ciphertext format');
  }
  const iv = sealed.subarray(1, 1 + IV_LEN);
  const tag = sealed.subarray(1 + IV_LEN, 1 + IV_LEN + TAG_LEN);
  const ct = sealed.subarray(1 + IV_LEN + TAG_LEN);
  const decipher = createDecipheriv(ALG, key, iv, { authTagLength: TAG_LEN });
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

export class LocalKeyService implements KeyService {
  readonly keyVersion = 1;
  readonly #masterKey: Buffer;

  constructor(masterKey: Buffer) {
    if (masterKey.length !== 32) throw new Error('Master key must be 32 bytes');
    this.#masterKey = Buffer.from(masterKey);
  }

  #clinicKey(clinicId: string): Buffer {
    return Buffer.from(
      hkdfSync('sha256', this.#masterKey, Buffer.from(clinicId), 'wardbell/clinic-kek/v1', 32),
    );
  }

  newCaseKey(clinicId: string, caseId: string): { dataKey: Buffer; wrappedKey: Buffer } {
    const dataKey = randomBytes(32);
    const wrappedKey = seal(this.#clinicKey(clinicId), dataKey, `case-key:${caseId}`);
    return { dataKey, wrappedKey };
  }

  unwrapCaseKey(clinicId: string, caseId: string, keyVersion: number, wrappedKey: Buffer): Buffer {
    if (keyVersion !== this.keyVersion) throw new Error(`Unknown key version ${keyVersion}`);
    return open(this.#clinicKey(clinicId), wrappedKey, `case-key:${caseId}`);
  }
}

/**
 * Field-level encryption with the case data key. The associated data binds the
 * ciphertext to its case and column, so a value cannot be moved to another row.
 */
export function encryptField(
  dataKey: Buffer,
  caseId: string,
  field: string,
  value: string,
): Buffer {
  return seal(dataKey, Buffer.from(value, 'utf8'), `field:${caseId}:${field}`);
}

export function decryptField(
  dataKey: Buffer,
  caseId: string,
  field: string,
  sealed: Buffer,
): string {
  return open(dataKey, sealed, `field:${caseId}:${field}`).toString('utf8');
}
