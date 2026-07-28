import { createHmac, randomBytes, createHash, createCipheriv, createDecipheriv } from 'crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateSecretBase32(bytes = 20): string {
  const buf = randomBytes(bytes);
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += BASE32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  const bytes: number[] = [];
  let bits = 0, value = 0;
  for (const ch of clean) {
    const idx = BASE32.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(bytes);
}

export function totpAt(secretBase32: string, when: number = Date.now(), step = 30, digits = 6): string {
  const counter = Math.floor(when / 1000 / step);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', base32Decode(secretBase32)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);
  return String(bin % 10 ** digits).padStart(digits, '0');
}

export function verifyTotp(secretBase32: string, token: string, window = 1): boolean {
  const clean = (token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const now = Date.now();
  for (let w = -window; w <= window; w++) {
    if (totpAt(secretBase32, now + w * 30_000) === clean) return true;
  }
  return false;
}

export function otpauthUrl(secretBase32: string, account: string, issuer = 'Lucky CRM'): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({ secret: secretBase32, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
  return `otpauth://totp/${label}?${params.toString()}`;
}

function encryptionKey(): Buffer {
  const s = process.env.AUTH_SECRET || 'dev-only-fallback-secret-please-set-AUTH_SECRET';
  return createHash('sha256').update(s + ':totp').digest();
}

export function encryptSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptSecret(blob: string): string {
  const [v, ivB64, tagB64, dataB64] = blob.split('.');
  if (v !== 'v1') throw new Error('bad-totp-blob');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64url')), decipher.final()]).toString('utf8');
}

export function generateBackupCodes(count = 10): { plain: string[]; hashed: string[] } {
  const plain: string[] = [];
  const hashed: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = randomBytes(5).toString('hex').slice(0, 8).toUpperCase();
    const fmt = raw.slice(0, 4) + '-' + raw.slice(4);
    plain.push(fmt);
    hashed.push(createHash('sha256').update(fmt).digest('hex'));
  }
  return { plain, hashed };
}

export function verifyBackupCode(hashedList: string[], code: string): { ok: boolean; remaining: string[] } {
  const norm = (code || '').toUpperCase().replace(/\s+/g, '');
  const hash = createHash('sha256').update(norm).digest('hex');
  const idx = hashedList.indexOf(hash);
  if (idx < 0) return { ok: false, remaining: hashedList };
  const remaining = hashedList.filter((_, i) => i !== idx);
  return { ok: true, remaining };
}
