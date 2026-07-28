import { prisma } from './db';

const LOCKOUT_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MIN = 15;
const LOCKOUT_DURATION_MIN = 15;

export async function isLockedOut(email: string, ip: string | null): Promise<{ locked: boolean; retryAfterMin?: number }> {
  const since = new Date(Date.now() - LOCKOUT_DURATION_MIN * 60_000);
  const [byEmail, byIp] = await Promise.all([
    prisma.loginAttempt.count({ where: { email, success: false, createdAt: { gte: since } } }),
    ip ? prisma.loginAttempt.count({ where: { ip, success: false, createdAt: { gte: since } } }) : Promise.resolve(0),
  ]);
  if (byEmail >= LOCKOUT_ATTEMPTS || byIp >= LOCKOUT_ATTEMPTS * 3) {
    return { locked: true, retryAfterMin: LOCKOUT_DURATION_MIN };
  }
  return { locked: false };
}

export async function recordAttempt(email: string, ip: string | null, userAgent: string | null, success: boolean, reason: string) {
  await prisma.loginAttempt.create({ data: { email, ip, userAgent, success, reason } }).catch(() => {});
}

export async function recentAttempts(email: string, limit = 20) {
  return prisma.loginAttempt.findMany({ where: { email }, orderBy: { createdAt: 'desc' }, take: limit });
}

export function ipFromHeadersRaw(headers: Headers): string | null {
  const x = headers.get('x-forwarded-for'); if (x) return x.split(',')[0]!.trim();
  return headers.get('x-real-ip') || null;
}

export { LOCKOUT_ATTEMPTS, LOCKOUT_WINDOW_MIN, LOCKOUT_DURATION_MIN };
