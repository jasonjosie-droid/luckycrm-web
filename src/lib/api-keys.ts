import { createHash, randomBytes } from 'crypto';
import { prisma } from './db';

export const SCOPES = [
  'accounts:read', 'accounts:write',
  'campaigns:read',
  'alerts:read', 'alerts:write',
  'notifications:read',
  'webhooks:manage',
  '*',
] as const;

export type Scope = typeof SCOPES[number];

export function generateApiKey(): { full: string; prefix: string; hash: string } {
  const body = randomBytes(24).toString('base64url');
  const prefix = 'lp_live_' + body.slice(0, 8);
  const full = 'lp_live_' + body;
  const hash = createHash('sha256').update(full).digest('hex');
  return { full, prefix, hash };
}

export function hashKey(fullKey: string): string {
  return createHash('sha256').update(fullKey).digest('hex');
}

export async function findKeyByToken(token: string): Promise<{ id: number; scopes: string[]; status: string; expiresAt: Date | null } | null> {
  if (!token || !token.startsWith('lp_live_')) return null;
  const hash = hashKey(token);
  const key = await prisma.apiKey.findUnique({ where: { hash } });
  if (!key) return null;
  return { id: key.id, scopes: JSON.parse(key.scopes || '[]'), status: key.status, expiresAt: key.expiresAt };
}

export async function touchKey(id: number, ip: string | null) {
  await prisma.apiKey.update({ where: { id }, data: { lastUsedAt: new Date(), lastUsedIp: ip } });
}

export function hasScope(scopes: string[], required: Scope): boolean {
  if (scopes.includes('*')) return true;
  return scopes.includes(required);
}
