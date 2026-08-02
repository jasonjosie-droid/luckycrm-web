import { randomBytes, createHash } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; // no 0/O/1/I/l ambiguity
const TOKEN_PREFIX = 'lpp_live_';
const TOKEN_BODY_LEN = 32;

export function generateLppToken(): { token: string; prefix: string } {
  const buf = randomBytes(TOKEN_BODY_LEN);
  let body = '';
  for (let i = 0; i < TOKEN_BODY_LEN; i++) body += ALPHABET[buf[i] % ALPHABET.length];
  const token = TOKEN_PREFIX + body;
  const prefix = token.slice(0, 16); // "lpp_live_XXXXXXX" for UI display
  return { token, prefix };
}

export function hashLppToken(token: string): string {
  const pepper = process.env.LPP_TOKEN_PEPPER || 'lpp-dev-pepper-change-me';
  return createHash('sha256').update(token + '|' + pepper).digest('hex');
}

export function isValidLppTokenFormat(input: string): boolean {
  return typeof input === 'string' && input.startsWith(TOKEN_PREFIX) && input.length === TOKEN_PREFIX.length + TOKEN_BODY_LEN;
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.get('authorization') || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

export const MASTERMIND_ROOT_SLUG = 'mastermind-root';
