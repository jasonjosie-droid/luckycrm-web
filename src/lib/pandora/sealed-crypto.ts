// PANDORA · sealed layer crypto — AES-256-GCM with 3-field packing.
// Shape: DATA_CONTRACT §3 (bodyEnc / ivB64 / tagB64 as separate DB columns).
//
// Pattern re-use, NOT function re-use:
//   - Context Library `Encryptor.encrypt('aes-256-gcm', ...)` packs iv|tag|ct
//     into ONE combined string (used by AI keys, prepaid cards, Telegram tokens).
//     That combined string does NOT match the 3-field spec in DATA_CONTRACT §3.
//   - Rather than fight the dispatcher, we implement AES-256-GCM inline here
//     with the same key-material convention (`LP_AI_KEY_ENC_SECRET`, 32 bytes),
//     and split iv / tag / ciphertext into their own columns per spec.
//   - This keeps sealed layer forward-compat with per-column key rotation, and
//     avoids any string-parsing coupling to the dispatcher's internal format.
//
// Prod requires LP_AI_KEY_ENC_SECRET (AI keys already depend on it). Dev-only
// fallback derives a key from AUTH_SECRET so `npm run build` on a fresh
// checkout does not crash. P2 FIX-2: in production the fallback is REFUSED
// (throws SealedKeyMissingError) — silently switching keys guarantees data
// loss when the real env is restored (GCM auth tag mismatch, permanent).

import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
} from 'node:crypto';

const ALG = 'aes-256-gcm';

export class SealedKeyMissingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SealedKeyMissingError';
  }
}

function loadKey(): Buffer {
  const raw = process.env.LP_AI_KEY_ENC_SECRET;
  if (raw) {
    // Same acceptance rules as ai/key-encryptor: hex64 or base64 → 32 bytes.
    if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
    try {
      const b = Buffer.from(raw, 'base64');
      if (b.length === 32) return b;
    } catch {
      /* fall through */
    }
  }
  // P2 FIX-2: production MUST fail loud. Deriving from AUTH_SECRET would silently
  // encrypt with a different key; when the real LP_AI_KEY_ENC_SECRET is restored
  // every sealed row written during the gap becomes permanently undecryptable
  // (GCM auth tag mismatch is not recoverable). Refuse to encrypt or decrypt.
  if (process.env.NODE_ENV === 'production') {
    throw new SealedKeyMissingError(
      'LP_AI_KEY_ENC_SECRET is required in production. Refusing to fall back to AUTH_SECRET-derived key (would silently split ciphertext into two undecryptable populations when the real key is restored).',
    );
  }
  const fallback = process.env.AUTH_SECRET;
  if (!fallback) {
    throw new SealedKeyMissingError(
      'PANDORA sealed: neither LP_AI_KEY_ENC_SECRET nor AUTH_SECRET set. Generate LP_AI_KEY_ENC_SECRET with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    );
  }
  return createHash('sha256').update(String(fallback) + ':pandora-sealed').digest();
}

export type SealedBlob = { bodyEnc: string; ivB64: string; tagB64: string };

export function sealEncrypt(plaintext: string): SealedBlob {
  const key = loadKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALG, key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    bodyEnc: ct.toString('base64'),
    ivB64: iv.toString('base64'),
    tagB64: tag.toString('base64'),
  };
}

export function sealDecrypt(blob: SealedBlob): string {
  const key = loadKey();
  const iv = Buffer.from(blob.ivB64, 'base64');
  const tag = Buffer.from(blob.tagB64, 'base64');
  const ct = Buffer.from(blob.bodyEnc, 'base64');
  const decipher = createDecipheriv(ALG, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}
