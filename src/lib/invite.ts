import { randomBytes } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function generateInviteCode(len = 24): string {
  const buf = randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[buf[i] % ALPHABET.length];
  return out;
}

export const INVITE_DEFAULT_TTL_DAYS = 14;
export const INVITE_MAX_TTL_DAYS = 90;
// K11 (D95): thang 3 bậc — thang mở đủ.
export const INVITE_ALLOWED_ROLES = ['FOUNDER', 'LEADER', 'STAFF'] as const;
export type InviteRole = (typeof INVITE_ALLOWED_ROLES)[number];

export function isValidInviteRole(role: unknown): role is InviteRole {
  return typeof role === 'string' && (INVITE_ALLOWED_ROLES as readonly string[]).includes(role);
}
