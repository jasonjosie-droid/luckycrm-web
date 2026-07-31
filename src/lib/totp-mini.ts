// Mini TOTP (RFC 6238) — identical algo với LPP src/lib/totp-mini.js.
// Copy-paste để Jason so kết quả compute giữa LKCRM UI + LPP + 2fa.live real-time.
// Web Crypto API (browser + Node 20+).

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(raw: string): Uint8Array {
  const clean = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z2-7=]/g, '')
    .replace(/=+$/, '');
  const bytes: number[] = [];
  let bits = 0, value = 0;
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

export function parseOtpauth(raw: string): { secret: string; algorithm: string; digits: number; period: number } | null {
  const s = String(raw || '').trim();
  if (!/^otpauth:\/\/totp\//i.test(s)) return null;
  const q = s.indexOf('?');
  if (q < 0) return null;
  const params = new URLSearchParams(s.slice(q + 1));
  const secret = params.get('secret');
  if (!secret) return null;
  return {
    secret,
    algorithm: (params.get('algorithm') || 'SHA1').toUpperCase(),
    digits: parseInt(params.get('digits') || '6', 10) || 6,
    period: parseInt(params.get('period') || '30', 10) || 30,
  };
}

export async function computeTotp(rawSecretOrUri: string, opts: { digits?: number; step?: number; period?: number; algorithm?: string; tSeconds?: number } = {}): Promise<string> {
  const parsed = parseOtpauth(rawSecretOrUri) || { secret: String(rawSecretOrUri || ''), algorithm: 'SHA1', digits: 6, period: 30 };
  const digits = opts.digits ?? parsed.digits;
  const step = opts.step ?? opts.period ?? parsed.period;
  const algorithm = String(opts.algorithm ?? parsed.algorithm).toUpperCase();
  const t = typeof opts.tSeconds === 'number' ? opts.tSeconds : Math.floor(Date.now() / 1000);
  const counter = Math.floor(t / step);

  const counterBuf = new Uint8Array(8);
  const view = new DataView(counterBuf.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const key = base32Decode(parsed.secret);
  if (!key.length) throw new Error('base32 decode empty');

  const hashName = algorithm === 'SHA256' ? 'SHA-256' : algorithm === 'SHA512' ? 'SHA-512' : 'SHA-1';
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: hashName }, false, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, counterBuf);
  const hash = new Uint8Array(sigBuf);

  const offset = hash[hash.length - 1] & 0x0f;
  const binary =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);
  const code = binary % Math.pow(10, digits);
  return String(code).padStart(digits, '0');
}

export function totpRemainingSeconds(step = 30): number {
  return step - Math.floor(Date.now() / 1000) % step;
}
