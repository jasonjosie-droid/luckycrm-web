import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

const SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'dev-secret-change-me-please-change-me-please');
const COOKIE = 'lucky_session';
const CHALLENGE_COOKIE = 'lucky_2fa';

export type Session = { sub: number; email: string; role: string; name: string; employeeId?: number | null; isMastermind?: boolean };

// P8 2026-08-02: role migration OWNER→FOUNDER, ADMIN/MANAGER→LEADER, others→MEMBER.
// Legacy names kept in ROLE_RANK for backward compat with existing hasAtLeast('ADMIN') calls.
export const ROLES = ['FOUNDER', 'LEADER', 'MEMBER', 'OWNER', 'ADMIN', 'MANAGER', 'MEDIA_BUYER', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

const ROLE_RANK: Record<string, number> = {
  FOUNDER: 5, OWNER: 5,
  LEADER: 3, ADMIN: 3, MANAGER: 3,
  MEMBER: 1, MEDIA_BUYER: 1, VIEWER: 1,
};

export function canWrite(role: string) { return (ROLE_RANK[role] || 0) >= ROLE_RANK.MEMBER; }
export function canManageUsers(role: string) { return (ROLE_RANK[role] || 0) >= ROLE_RANK.LEADER; }
export function canViewAudit(role: string) { return (ROLE_RANK[role] || 0) >= ROLE_RANK.LEADER; }
export function isOwner(role: string) { return role === 'FOUNDER' || role === 'OWNER'; }
export function hasAtLeast(role: string, min: Role) { return (ROLE_RANK[role] || 0) >= (ROLE_RANK[min] || 0); }
export function canBypassWorkspace(session: Pick<Session, 'isMastermind'>) { return !!session.isMastermind; }

export async function signSession(session: Session) {
  return await new SignJWT({ ...session })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(SECRET);
}

export async function setSessionCookie(token: string) {
  const c = await cookies();
  c.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 7 });
}

export async function clearSessionCookie() {
  const c = await cookies();
  c.delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const c = await cookies();
  const token = c.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return payload as unknown as Session;
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/login');
  return s;
}

export async function requireRole(min: Role): Promise<Session> {
  const s = await requireSession();
  if (!hasAtLeast(s.role, min)) redirect('/dashboard');
  return s;
}

export async function checkApiRole(min: Role): Promise<Session | Response> {
  const s = await getSession();
  if (!s) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!hasAtLeast(s.role, min)) {
    return new Response(JSON.stringify({ ok: false, error: 'forbidden', need: min }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }
  return s;
}

export async function issueSession(session: Session) {
  const token = await signSession(session);
  await setSessionCookie(token);
  await clearChallenge();
}

export async function issueChallenge(userId: number) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(SECRET);
  const c = await cookies();
  c.set(CHALLENGE_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 300 });
}

export async function readChallenge(): Promise<{ sub: number } | null> {
  const c = await cookies();
  const token = c.get(CHALLENGE_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return { sub: Number(payload.sub) };
  } catch { return null; }
}

export async function clearChallenge() {
  const c = await cookies();
  c.delete(CHALLENGE_COOKIE);
}

export function checkDeviceToken(req: Request): boolean {
  const want = process.env.EXTENSION_DEVICE_TOKEN || '';
  if (!want) return true;
  const auth = req.headers.get('authorization') || '';
  const got = auth.replace(/^Bearer\s+/i, '').trim();
  return got === want;
}
