import { createPublicKey, verify } from 'node:crypto';

/**
 * Proof of possession of the device key (ADR 0011, TECHNICAL_FRAMEWORK_ES §6.1).
 *
 * The browser signs every companion request with the non-extractable key it generated
 * when it linked. A stolen session cookie alone is therefore useless. Header format:
 *   x-wb-proof: v1.<unix seconds>.<nonce>.<signature, base64url, raw r||s>
 * The signed text binds the method, the path with query, the time and the nonce. The server
 * checks it against the key of the device that the cookie belongs to, so a signature cannot
 * be moved to another request or another device (the cookie is HttpOnly: the page never
 * sees it, so it cannot be part of the text).
 */
export const PROOF_HEADER = 'x-wb-proof';
export const PROOF_WINDOW_SECONDS = 120;

export type ProofInput = Readonly<{ method: string; url: string; header: unknown }>;

export function proofMessage(method: string, url: string, seconds: number, nonce: string): string {
  return `wb-proof-v1\n${method.toUpperCase()}\n${url}\n${seconds}\n${nonce}`;
}

export type ParsedProof = Readonly<{ seconds: number; nonce: string; signature: Buffer }>;

export function parseProof(header: unknown): ParsedProof | null {
  if (typeof header !== 'string' || header.length > 300) return null;
  const m = /^v1\.(\d{9,11})\.([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{86})$/.exec(header);
  if (!m?.[1] || !m[2] || !m[3]) return null;
  return { seconds: Number(m[1]), nonce: m[2], signature: Buffer.from(m[3], 'base64url') };
}

/** Verifies an ECDSA P-256 / SHA-256 signature made with WebCrypto (raw r||s). */
export function signatureValid(publicKeyJson: string, message: string, signature: Buffer): boolean {
  try {
    const jwk = JSON.parse(publicKeyJson) as { kty: string; crv: string; x: string; y: string };
    const key = createPublicKey({
      key: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
      format: 'jwk',
    });
    return verify('sha256', Buffer.from(message), { key, dsaEncoding: 'ieee-p1363' }, signature);
  } catch {
    return false; // a malformed stored key never validates
  }
}
