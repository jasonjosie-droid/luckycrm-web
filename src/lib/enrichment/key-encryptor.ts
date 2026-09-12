// K-TRAFFIC-V2-β · D386 · AES-256-GCM encryptor for EnrichmentProviderKey at-rest.
// Requires env: ENRICHMENT_PROVIDER_KEY_ENC_SECRET (32 bytes, hex or base64).
//
// Format lưu trong EnrichmentProviderKey.keyEnc: `${iv_b64}:${ciphertext_b64}:${tag_b64}`.
// Reason: fits schema.prisma String field; decrypt roundtrip verified via
// tests/kt-traffic-v2-beta-encryption.test.mjs.

import crypto from 'node:crypto';

const ALG = 'aes-256-gcm';
const IV_BYTES = 12;
const KEY_BYTES = 32;

function getSecret(): Buffer {
  const raw = process.env.ENRICHMENT_PROVIDER_KEY_ENC_SECRET;
  if (!raw) {
    throw new Error(
      'ENRICHMENT_PROVIDER_KEY_ENC_SECRET not set. Generate with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    );
  }
  // Accept hex (64 chars) or base64 (44 chars incl padding). Auto-detect.
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  const b64 = Buffer.from(raw, 'base64');
  if (b64.length === KEY_BYTES) return b64;
  throw new Error(`ENRICHMENT_PROVIDER_KEY_ENC_SECRET must be 32 bytes (hex64 or base64). Got ${b64.length} bytes.`);
}

export function encryptKey(plaintext: string): string {
  const secret = getSecret();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALG, secret, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${enc.toString('base64')}:${tag.toString('base64')}`;
}

export function decryptKey(stored: string): string {
  const secret = getSecret();
  const parts = stored.split(':');
  if (parts.length !== 3) throw new Error('malformed-key-enc');
  const [ivB64, encB64, tagB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const enc = Buffer.from(encB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  if (iv.length !== IV_BYTES) throw new Error('invalid-iv-length');
  const decipher = crypto.createDecipheriv(ALG, secret, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(enc), decipher.final()]);
  return dec.toString('utf8');
}

// Return last 4 chars of decrypted key for UI display (never log full key).
export function keyPreview(stored: string): string {
  try {
    const dec = decryptKey(stored);
    return dec.length > 4 ? `••••${dec.slice(-4)}` : '••••';
  } catch {
    return '••••';
  }
}
