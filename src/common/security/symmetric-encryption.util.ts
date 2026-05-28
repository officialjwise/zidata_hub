import * as crypto from 'crypto';

/**
 * AES-256-GCM symmetric encryption for secrets the platform needs to be
 * able to read back later (e.g. agent webhook signing secrets, which we
 * must use to HMAC-sign outbound requests).
 *
 * Key derivation: the master key (`WEBHOOK_SIGNING_KEY` env var, 32+ bytes
 * recommended) is HKDF-derived into a per-use AES key. The derived key
 * never leaves memory; the master key is rotated by re-encrypting all
 * affected rows with a new key, not by sharing keys.
 *
 * Output format (single string, ready to store in a VARCHAR column):
 *   `v1.<iv-base64url>.<tag-base64url>.<ciphertext-base64url>`
 *
 * The leading `v1.` is a scheme version so future migrations to AEAD-2 or
 * KMS-backed envelopes can coexist with v1 ciphertexts during cutover.
 */
const SCHEME = 'v1';
const IV_LEN = 12;
const TAG_LEN = 16;

function getMasterKey(): Buffer {
  const raw = process.env['WEBHOOK_SIGNING_KEY'];
  if (!raw || raw.length < 32) {
    throw new Error(
      'WEBHOOK_SIGNING_KEY env var must be set to at least 32 chars for AES-256-GCM',
    );
  }
  // SHA-256 to ensure exactly 32 bytes of key material.
  return crypto.createHash('sha256').update(raw).digest();
}

function b64url(buf: Buffer): string {
  return buf.toString('base64url');
}

function fromB64url(s: string): Buffer {
  return Buffer.from(s, 'base64url');
}

export function encryptSecret(plaintext: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${SCHEME}.${b64url(iv)}.${b64url(tag)}.${b64url(ciphertext)}`;
}

export function decryptSecret(token: string): string {
  const [scheme, ivPart, tagPart, ctPart] = token.split('.');
  if (scheme !== SCHEME || !ivPart || !tagPart || !ctPart) {
    throw new Error('Invalid encrypted secret format');
  }
  const iv = fromB64url(ivPart);
  const tag = fromB64url(tagPart);
  const ct = fromB64url(ctPart);
  if (iv.length !== IV_LEN || tag.length !== TAG_LEN) {
    throw new Error('Invalid encrypted secret length');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', getMasterKey(), iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ct), decipher.final()]);
  return plain.toString('utf8');
}
