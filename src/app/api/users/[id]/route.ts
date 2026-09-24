import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { checkApiRole, ROLES, hasWsRole, type Session } from '@/lib/auth';
import { isFounderAccount } from '@/lib/founder-account';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { audit, ipFromRequest } from '@/lib/audit';
import { returnProfilesOfUser } from '@/lib/affiliate-profile/handover';

export const runtime = 'nodejs';

// F-09 cross-workspace guard (D464 · HF-1): EVERY session — elevated included — may
// only touch a user who holds a Membership in the caller's active workspace. Returns
// that workspace id, or null ⇒ caller answers 404 (cross-tenant isolation · D465).
async function targetActiveWorkspace(session: Session, userId: number): Promise<number | null> {
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
  if (!activeWs) return null;
  const shared = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: activeWs } },
    select: { id: true },
  });
  return shared ? activeWs : null;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // D472 (HF-1): API gate → 401 no session / 403 wrong role (was the page redirect helper).
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;
  const { id } = await params;
  const userId = Number(id);
  const body = await req.json().catch(() => ({}));
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  // Order (HF-1 · D465 × D474): cross-tenant isolation FIRST (404 · no existence leak
  // across workspaces), THEN the Founder-owner rule (403) inside the tenant boundary.
  const activeWs = await targetActiveWorkspace(session, userId);
  if (activeWs == null) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  // D474: only the owner may modify a Founder's account — elevated included.
  if (target.id !== session.sub && await isFounderAccount(target)) {
    return NextResponse.json({ ok: false, error: 'cannot-modify-founder' }, { status: 403 });
  }

  // go-live-3f X1c: employee link handled separately (Employee.userId), not on User row.
  if (body.employeeId !== undefined && activeWs) {
    // Unlink any prior Employee for this user in active ws, then re-link if new id given.
    await prisma.employee.updateMany({
      where: { workspaceId: activeWs, userId },
      data: { userId: null },
    });
    if (body.employeeId) {
      await prisma.employee.updateMany({
        where: { id: Number(body.employeeId), workspaceId: activeWs, userId: null },
        data: { userId },
      });
    }
  }

  const data: Record<string, unknown> = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.status !== undefined) data.status = body.status;
  if (body.role !== undefined) {
    if (!ROLES.includes(body.role)) return NextResponse.json({ ok: false, error: 'bad-role' }, { status: 400 });
    if (body.role === 'FOUNDER' && !await hasWsRole(session, 'FOUNDER')) return NextResponse.json({ ok: false, error: 'only-founder-promotes-to-founder' }, { status: 403 });
    data.role = body.role;
  }
  if (body.password !== undefined) {
    if (typeof body.password !== 'string' || body.password.length < 6) return NextResponse.json({ ok: false, error: 'password-too-short' }, { status: 400 });
    data.passwordHash = await bcrypt.hash(body.password, 10);
  }
  const updated = await prisma.user.update({ where: { id: userId }, data });
  await audit(session, { action: 'USER.UPDATE', target: 'user', targetId: userId, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, user: { id: updated.id, role: updated.role, status: updated.status, name: updated.name } });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // D472 (HF-1): API gate → 401 no session / 403 wrong role (was the page redirect helper).
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;
  const { id } = await params;
  const userId = Number(id);
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  // Order (HF-1 · D465 × D474): cross-tenant 404 first, then the Founder-owner 403.
  if ((await targetActiveWorkspace(session, userId)) == null) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  // D474: only the owner may disable a Founder's account — elevated included.
  if (target.id !== session.sub && await isFounderAccount(target)) {
    return NextResponse.json({ ok: false, error: 'cannot-delete-founder' }, { status: 403 });
  }
  if (target.id === session.sub) return NextResponse.json({ ok: false, error: 'cannot-delete-self' }, { status: 400 });
  // K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D410/D417 · R-M2):
  // On deactivate, every AffiliateProfile owned by this user is re-assigned
  // to the workspace's single LEADER (else FOUNDER) in the SAME transaction.
  // If the transaction throws, the user stays ACTIVE (no orphan profiles).
  const ip = ipFromRequest(req);
  const returnResults = await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { status: 'DISABLED' } });
    return returnProfilesOfUser(tx as unknown as Parameters<typeof returnProfilesOfUser>[0], session, userId, ip);
  });
  await audit(session, {
    action: 'USER.DEACTIVATE',
    target: 'user',
    targetId: userId,
    meta: { affiliateProfileReturns: returnResults },
    ip,
  });
  return NextResponse.json({ ok: true, affiliateProfileReturns: returnResults });
}
