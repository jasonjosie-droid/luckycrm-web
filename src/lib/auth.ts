import { cache } from 'react';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { resolveEffectiveWorkspaceId } from './effective-workspace-lookup';
import { prisma } from './db';

const SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'dev-secret-change-me-please-change-me-please');
const COOKIE = 'lucky_session';
const CHALLENGE_COOKIE = 'lucky_2fa';

// go-live-3f X1d (2026-08-03): dropped `employeeId?` claim from Session.
// One User → N Employee (per workspace). Callers use getActiveEmployeeId(session)
// from `./employee-context` to resolve the Employee row for the active workspace.
export type Session = { sub: number; email: string; role: string; name: string; isElevated?: boolean; _elevExp?: number; _elevWs?: number };

// P-D (2026-08-02): elevated-mode window. `isElevated` in a session is the
// EPHEMERAL elevated state (default false — a plain FOUNDER). It flips true only after
// step-up 2FA at /settings/identity-reveal, for ELEVATION_MS, then auto-downgrades.
// Eligibility to elevate = FOUNDER role + the user's own step-up 2FA (D468) — no
// DB identity flag. Every session starts non-elevated (login sets isElevated=false).
export const ELEVATION_MS = 30 * 60 * 1000;
// D476 (HF-1): elevation is bound to the workspace where step-up completed —
// `_elevWs` stamps it; getSession() downgrades whenever the active workspace differs.
export function elevatedSession(session: Session, wsId: number): Session {
  return { ...session, isElevated: true, _elevExp: Date.now() + ELEVATION_MS, _elevWs: wsId };
}

// D476 (HF-1): the plain, non-elevated form of a session (elevation claims stripped).
export function plainSession(session: Session): Session {
  const { _elevExp, _elevWs, ...rest } = session;
  void _elevExp; void _elevWs;
  return { ...rest, isElevated: false };
}

// Must match WORKSPACE_COOKIE in ./workspace + ./effective-workspace-lookup.
const WORKSPACE_COOKIE = 'lucky_workspace';

// D476 (HF-1) · sticky half: called by writeWorkspaceCookie() — the single write path
// for every workspace change (switch · invite accept · first-workspace create). Moving
// an elevated session to any workspace other than the stamped one re-signs it plain,
// so switching back does NOT restore elevation (re-do step-up 2FA).
export async function endElevationOnWorkspaceChange(nextWsId: number): Promise<void> {
  const s = await getSession();
  if (!s || !mustEndElevationOnWrite(s, nextWsId)) return;
  await setSessionCookie(await signSession(plainSession(s)));
}

// K11 (D93·D95): thang 3 bậc. Nguồn thuần ở role-rank.mjs
// (client-safe · không I/O) — auth.ts wrap để giữ type Role + hasAtLeast hỏng-đóng.
import { ROLES_LADDER, ROLE_RANK, hasAtLeastRank } from './role-rank.mjs';
import { elevationHolds, mustEndElevationOnWrite } from './elevation-bound.mjs';
export { ROLE_RANK };
export const ROLES = ROLES_LADDER;
export type Role = (typeof ROLES_LADDER)[number];

export function canWrite(role: string) { return hasAtLeastRank(role, 'STAFF'); }
export function canManageUsers(role: string) { return hasAtLeastRank(role, 'LEADER'); }
export function canViewAudit(role: string) { return hasAtLeastRank(role, 'LEADER'); }
export function isFounder(role: string) { return role === 'FOUNDER'; }
export function hasAtLeast(role: string, min: Role) { return hasAtLeastRank(role, min); }
// D464 (Block 2a): `canBypassWorkspace` REMOVED — no code may bypass workspace
// scoping. Elevated sessions are scoped to their own membership like everyone
// (cross-tenant sight is gone). Role-tier semantics stay via wsRole:'SYSTEM' (2b).

// ── P-R1 (2026-08-02) · HF-WS-SOURCE (D109·D110 · 2026-08-17): effective workspace role
// RBAC source of truth = Membership.role for the ACTIVE workspace (decision R-D1).
// User.role is NO LONGER used to gate workspace permissions (decision R-D3).
// Elevated-mode super access = isElevated (decision R-D3), never the role string.
//
// HF-WS-SOURCE: nguồn duy nhất giải mã workspace hiệu dụng là
// `resolveEffectiveWorkspaceId` (`effective-workspace-lookup.ts`). Lọc
// system-root cho non-elevated ở tầng đó, không lặp ở đây (RULE-3).
// PERF-01α · V1 · React cache() dedupe trong 1 request (không cross-request).
// Nhiều RSC render trong cùng request tree gọi getEffectiveRole(session) sẽ
// chia sẻ 1 lần I/O. KHÔNG dùng unstable_cache — nó cấm cookies() bên trong.
export const getEffectiveRole = cache(
  async (session: Session): Promise<{ wsId: number | null; wsRole: string | null }> => {
    return resolveEffectiveWorkspaceId(session);
  },
);

// Effective-role permission gate. Use this instead of hasAtLeast(session.role, …).
// No active-workspace role → deny (fail-safe).
//
// 🟥 D458 (Block 2b): the `if (session.isElevated) return true` god-mode bypass is
// REMOVED — an elevated Founder passes role checks by its REAL effective rank
// (FOUNDER via the resolver), never a rank above FOUNDER. Elevated-only powers are
// gated separately by `requireElevated`/`checkElevatedApi` (a capability, not a rank).
//
// PERF-01β · V1 · React cache() dedupe TRONG cùng RSC render tree. Cache key
// = (session, min) — reference-equal cho session (1 request = 1 object) + string
// equality cho min ⇒ N call `hasWsRole(sess, 'LEADER')` = 1 lookup.
export const hasWsRole = cache(
  async (session: Session, min: Role): Promise<boolean> => {
    const { wsRole } = await getEffectiveRole(session);
    return wsRole ? hasAtLeast(wsRole, min) : false;
  },
);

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

// PERF-01α · V1 · getSession() không có args ⇒ React cache() dedupe hoàn hảo
// trong 1 request. requireSession/checkApiRole/checkElevatedApi và MỌI RSC caller
// đều chia sẻ 1 lần jwtVerify. CẤM unstable_cache: hàm này gọi cookies() bên
// trong, unstable_cache sẽ throw runtime (memory feedback_next15_unstable_cache_cookies).
export const getSession = cache(async (): Promise<Session | null> => {
  const c = await cookies();
  const token = c.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET);
    const s = payload as unknown as Session;
    // P-D: expired elevation → downgrade to FOUNDER on read (isElevated
    // false). Sessions with no _elevExp (e.g. normal login) are unaffected.
    if (s.isElevated && s._elevExp && s._elevExp < Date.now()) {
      return { ...s, isElevated: false };
    }
    // D476 (HF-1) · read-time half: elevation is valid ONLY in the workspace where
    // step-up completed. No stamp, or an active-workspace cookie that differs from it
    // ⇒ downgrade (fail-closed). Every isElevated consumer inherits this bound.
    if (s.isElevated && !elevationHolds(s, c.get(WORKSPACE_COOKIE)?.value)) {
      return { ...s, isElevated: false };
    }
    return s;
  } catch {
    return null;
  }
});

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

// K14z-γ-1b · V1 · D168 · nhà chung URL-scoped (§5 ARCHITECTURE_CONTRACT).
// Handler chạy dưới /api/workspaces/[id]/* nhận wsId TỪ URL param, không phải
// từ effective workspace của session. Cửa phải kiểm session có Membership tại
// wsId ĐÓ với role ≥ min. Response 401 (no session) · 404 (non-member · D465 · HF-2) ·
// 403 (member below min) — khuôn checkApiRole. Wrap
// cache() dedupe intra-request (α V1) — args (number, Role) primitive nên
// reference/value equality tự động.
//
// 🟥 D464 (Block 2b · residue closure): the `if (s.isElevated) return s` bypass is
// REMOVED — a URL-supplied [id] + a membership-skip = enumerable cross-tenant
// access (D464 GUARD: any elevated path across a workspace boundary ⇒ FIX). An
// elevated session must hold a real membership at wsIdFromUrl with role ≥ min,
// exactly like hasWsRole. Own-ws elevated ops still pass (real FOUNDER rank).
export const checkApiRoleForWorkspace = cache(async (
  wsIdFromUrl: number,
  min: Role,
): Promise<Session | Response> => {
  const s = await getSession();
  if (!s) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: s.sub, workspaceId: wsIdFromUrl } },
  });
  // D465 (HF-2): a NON-member gets 404 — cross-tenant isolation never confirms that a
  // foreign workspace/resource exists. A member below `min` gets an honest 403 (D472).
  if (!m) {
    return new Response(JSON.stringify({ ok: false, error: 'not-found' }), {
      status: 404, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!hasAtLeast(m.role, min)) {
    return new Response(JSON.stringify({ ok: false, error: 'forbidden', need: min }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }
  return s;
});

// Elevated-mode gates (K-WHITEWASH Block 3 · D465 · D471). `isElevated` respects
// elevation (P-D.1a) — a non-elevated session is treated as a plain user here.
// These gate a role/admin CAPABILITY (D470/D471), so an authenticated-but-unelevated
// caller now gets an HONEST 403, not an opaque feature-hiding 404: pages call
// `checkElevated()` and `return <Forbidden/>` on null; APIs get a 403 Response.
// (Cross-tenant isolation gates keep their 404 · D465 — those are a different class.)
// `label` identifies which route (kept for signature parity).
// K-WHITEWASH Block 1 (D459): the route-probe tripwire is already removed — the
// standard AuditLog is the only audit surface.
//
// checkElevated: page-level, check-style. Returns the session when elevated, else
// null so the caller can `return <Forbidden … />` (the page-level 403 render path).
// An unauthenticated caller still hits the authn redirect (requireSession →
// /login) — authn ≠ role (GLOSSARY §2.3), so no session is a login redirect, not a 403.
export async function checkElevated(label?: string): Promise<Session | null> {
  const s = await requireSession();
  return s.isElevated ? s : null;
}

// D472 (HF-1): authn ≠ role — no session → 401, authenticated-but-unelevated → 403.
export async function checkElevatedApi(label?: string): Promise<Session | Response> {
  const s = await getSession();
  if (!s) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!s.isElevated) {
    return new Response(JSON.stringify({ ok: false, error: 'forbidden' }), {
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
