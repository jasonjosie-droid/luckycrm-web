import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
import { prisma } from './db';

const SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'dev-secret-change-me-please-change-me-please');
const COOKIE = 'lucky_session';
const CHALLENGE_COOKIE = 'lucky_2fa';
// P-R1 (2026-08-02): mirrors lib/workspace.ts WORKSPACE_COOKIE. Kept local here to
// resolve effective workspace role without importing workspace.ts (avoids import cycle).
const WORKSPACE_COOKIE = 'lucky_workspace';

// go-live-3f X1d (2026-08-03): dropped `employeeId?` claim from Session.
// One User → N Employee (per workspace). Callers use getActiveEmployeeId(session)
// from `./employee-context` to resolve the Employee row for the active workspace.
export type Session = { sub: number; email: string; role: string; name: string; isSystem?: boolean; _elevExp?: number };

// P-D (2026-08-02): SYSTEM elevation window. `isSystem` in a session is the
// EPHEMERAL elevated state (default false — a plain FOUNDER). It flips true only after
// step-up 2FA at /settings/identity-reveal, for ELEVATION_MS, then auto-downgrades.
// User.isSystem (DB) is the persistent "may elevate" identity, never in the JWT
// by default. (Login-default flip to false is a separate, later step — P-D.1b.)
export const ELEVATION_MS = 30 * 60 * 1000;
export function elevatedSession(session: Session): Session {
  return { ...session, isSystem: true, _elevExp: Date.now() + ELEVATION_MS };
}

// P8 2026-08-02: role migration OWNER→FOUNDER, ADMIN/MANAGER→LEADER, others→MEMBER.
// Legacy names kept in ROLE_RANK for backward compat with existing hasAtLeast('ADMIN') calls.
export const ROLES = ['FOUNDER', 'LEADER', 'MEMBER', 'OWNER', 'ADMIN', 'MANAGER', 'MEDIA_BUYER', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

const ROLE_RANK: Record<string, number> = {
  SYSTEM: 9,
  FOUNDER: 5, OWNER: 5,
  LEADER: 3, ADMIN: 3, MANAGER: 3,
  MEMBER: 1, MEDIA_BUYER: 1, VIEWER: 1,
};

export function canWrite(role: string) { return (ROLE_RANK[role] || 0) >= ROLE_RANK.MEMBER; }
export function canManageUsers(role: string) { return (ROLE_RANK[role] || 0) >= ROLE_RANK.LEADER; }
export function canViewAudit(role: string) { return (ROLE_RANK[role] || 0) >= ROLE_RANK.LEADER; }
export function isOwner(role: string) { return role === 'FOUNDER' || role === 'OWNER'; }
export function hasAtLeast(role: string, min: Role) { return (ROLE_RANK[role] || 0) >= (ROLE_RANK[min] || 0); }
export function canBypassWorkspace(session: Pick<Session, 'isSystem'>) { return !!session.isSystem; }

// ── P-R1 (2026-08-02): effective workspace role ─────────────────────────────
// RBAC source of truth = Membership.role for the ACTIVE workspace (decision R-D1).
// User.role is NO LONGER used to gate workspace permissions (decision R-D3).
// System-level super access = isSystem (decision R-D3), never the role string.

async function readActiveWorkspaceId(): Promise<number | null> {
  const c = await cookies();
  const raw = c.get(WORKSPACE_COOKIE)?.value;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Resolve the role the user effectively holds in their active workspace.
// isSystem → 'SYSTEM' (system bypass). No membership → null (deny).
export async function getEffectiveRole(session: Session): Promise<{ wsId: number | null; wsRole: string | null }> {
  const wsId = await readActiveWorkspaceId();
  if (session.isSystem) return { wsId, wsRole: 'SYSTEM' };
  try {
    if (wsId) {
      const m = await prisma.membership.findUnique({
        where: { userId_workspaceId: { userId: session.sub, workspaceId: wsId } },
        select: { role: true },
      });
      if (m) return { wsId, wsRole: m.role };
    }
    // No valid active-workspace cookie → fall back to the user's default membership.
    const def = await prisma.membership.findFirst({
      where: { userId: session.sub },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      select: { workspaceId: true, role: true },
    });
    return def ? { wsId: def.workspaceId, wsRole: def.role } : { wsId: null, wsRole: null };
  } catch {
    return { wsId: null, wsRole: null };
  }
}

// Effective-role permission gate. Use this instead of hasAtLeast(session.role, …).
// SYSTEM bypass; no active-workspace role → deny (fail-safe).
export async function hasWsRole(session: Session, min: Role): Promise<boolean> {
  if (session.isSystem) return true;
  const { wsRole } = await getEffectiveRole(session);
  return wsRole ? hasAtLeast(wsRole, min) : false;
}

export async function signSession(session: Session) {
  // jose JWTPayload expects sub:string; our Session has sub:number (User.id).
  // Cast at sign boundary — getSession decode reads sub as number consistent with type.
  return await new SignJWT({ ...session } as unknown as import('jose').JWTPayload)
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
    const s = payload as unknown as Session;
    // P-D: expired SYSTEM elevation → downgrade to FOUNDER on read (isSystem
    // false). Sessions with no _elevExp (e.g. normal login) are unaffected.
    if (s.isSystem && s._elevExp && s._elevExp < Date.now()) {
      return { ...s, isSystem: false };
    }
    return s;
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
  if (!(await hasWsRole(s, min))) redirect('/dashboard');
  return s;
}

export async function checkApiRole(min: Role): Promise<Session | Response> {
  const s = await getSession();
  if (!s) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!(await hasWsRole(s, min))) {
    return new Response(JSON.stringify({ ok: false, error: 'forbidden', need: min }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }
  return s;
}

// P-D (2026-08-02): system-identity-only gates. `isSystem` respects elevation
// (P-D.1a) — a non-elevated session is treated as a plain user here. Both fail with
// 404 (never reveal the route exists), not 403.
// P-E (2026-08-03): a logged-in non-system user hitting one of these is a probe of a
// hidden route → record it (audit + private Telegram access alert) before the 404. `label`
// identifies which route for the alert.
export async function requireSystem(label?: string): Promise<Session> {
  const s = await requireSession();
  if (!s.isSystem) {
    const { recordProbe } = await import('./access-alert');
    await recordProbe(s, { kind: 'RESTRICTED_ROUTE', target: label ?? 'restricted-page' });
    notFound();
  }
  return s;
}

export async function checkSystemApi(label?: string): Promise<Session | Response> {
  const s = await getSession();
  if (!s || !s.isSystem) {
    if (s) {
      const { recordProbe } = await import('./access-alert');
      await recordProbe(s, { kind: 'RESTRICTED_ROUTE', target: label ?? 'restricted-api' });
    }
    return new Response(JSON.stringify({ ok: false, error: 'not-found' }), {
      status: 404, headers: { 'Content-Type': 'application/json' },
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
  const token = await new SignJWT({ sub: userId } as unknown as import('jose').JWTPayload)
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

// P1e.2 (2026-08-03): checkDeviceToken removed — no legacy /api/extension/*
// routes remain. LPP endpoints now use resolveLppToken from lib/lpp-auth.
