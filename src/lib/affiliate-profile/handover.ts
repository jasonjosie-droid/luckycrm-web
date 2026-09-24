// K-AFFPROFILE-MODEL M1 · 2026-09-13 · D410 handover · D417 fallback · R-M2
// Server-only: bandgiao/deactivate routines for AffiliateProfile ownership.
// D275 two-door: this module never imports client code and never accepts
// caller-supplied session role or userId strings — the routes call it with a
// verified Session and a target Employee/User id that has been membership-
// checked. Audit rows are written INSIDE the enclosing $transaction (D91
// "sửa được mà mất dấu là tệ hơn không cho sửa").
//
// D148 THỪA KẾ:
//   import { handoverProfile, returnProfilesOfUser } from '@/lib/affiliate-profile/handover'

import 'server-only';
import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/db';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';
import type { Session } from '@/lib/auth';

type TxClient = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

// Ladder ordering used purely for downward-only handover check (D410).
// Not a duplicate of role-rank.mjs — matches its ordering. D458/D470 (HF-1): no tier
// above FOUNDER and no elevated override — every caller is ranked by its REAL role.
const ROLE_RANK: Record<string, number> = {
  STAFF: 1,
  LEADER: 2,
  FOUNDER: 3,
};

function rankOf(role: string): number {
  return ROLE_RANK[role] ?? 0;
}

/**
 * Resolve the effective role of a userId inside a workspace. Returns null when
 * the user has no membership there. Used to enforce D410 "downward only".
 */
export async function roleOfUserInWorkspace(
  tx: TxClient,
  userId: number,
  workspaceId: number,
): Promise<'STAFF' | 'LEADER' | 'FOUNDER' | null> {
  const m = await tx.membership.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
    select: { role: true },
  });
  if (!m) return null;
  if (m.role === 'STAFF' || m.role === 'LEADER' || m.role === 'FOUNDER') return m.role;
  return null;
}

/**
 * D417 R-M2 fallback target for return-on-deactivate. If exactly one LEADER
 * exists in the workspace, return their userId; else fall back to the workspace
 * FOUNDER (first membership by ascending id — deterministic).
 * Returns null when no eligible target exists (workspace has no Leader and no
 * Founder — extreme corner: caller escalates in SHIP).
 *
 * NOTE Q-AOD-31: when >1 LEADER exist, we always fall back to FOUNDER — the
 * "which Leader" question is non-blocking per Master ruling; flagged in SHIP.
 */
export async function resolveReturnTarget(
  tx: TxClient,
  workspaceId: number,
): Promise<{ userId: number; role: 'LEADER' | 'FOUNDER' } | null> {
  const leaders = await tx.membership.findMany({
    where: { workspaceId, role: 'LEADER' },
    select: { userId: true },
    orderBy: { id: 'asc' },
  });
  if (leaders.length === 1) {
    return { userId: leaders[0].userId, role: 'LEADER' };
  }
  const founder = await tx.membership.findFirst({
    where: { workspaceId, role: 'FOUNDER' },
    select: { userId: true },
    orderBy: { id: 'asc' },
  });
  if (founder) return { userId: founder.userId, role: 'FOUNDER' };
  return null;
}

/**
 * Hand a single profile to a new owner. Enforces D410:
 *   • target must have a membership in the profile's workspace
 *   • target role rank must be STRICTLY LESS than caller role rank
 *     (Founder → Leader/Staff · Leader → Staff · never upward or sideways)
 *   • target must be a distinct user (no self-handover)
 * Writes AFFILIATE_PROFILE.HANDOVER audit inside the tx.
 * Returns the updated profile ownerUserId + rank details for the caller.
 */
export async function handoverProfile(
  tx: TxClient,
  session: Session,
  profileId: number,
  targetUserId: number,
  ip: string | null,
): Promise<{ ok: true; fromUserId: number; toUserId: number } | { ok: false; error: string; status: number }> {
  const profile = await tx.affiliateProfile.findUnique({
    where: { id: profileId },
    select: { id: true, workspaceId: true, ownerUserId: true, profileCode: true, status: true },
  });
  if (!profile) return { ok: false, error: 'not-found', status: 404 };
  if (profile.status === 'ARCHIVED') return { ok: false, error: 'archived', status: 409 };

  // Caller must have membership in the profile's workspace — EVERY session, elevated
  // included (D464 · HF-1: no cross-tenant handover).
  const callerRole = await roleOfUserInWorkspace(tx, session.sub, profile.workspaceId);
  if (!callerRole) {
    // D465 (HF-2): cross-tenant → 404 (never confirm the profile exists to a non-member).
    return { ok: false, error: 'not-found', status: 404 };
  }
  const targetRole = await roleOfUserInWorkspace(tx, targetUserId, profile.workspaceId);
  if (!targetRole) return { ok: false, error: 'target-not-in-workspace', status: 400 };
  if (targetUserId === profile.ownerUserId) {
    return { ok: false, error: 'target-is-current-owner', status: 400 };
  }
  // D410 downward-only — by REAL membership rank for every caller (D470 · HF-1).
  const callerRank = rankOf(callerRole);
  const targetRank = rankOf(targetRole);
  if (targetRank >= callerRank) {
    return { ok: false, error: 'handover-not-downward', status: 403 };
  }
  const previousOwnerId = profile.ownerUserId;
  await tx.affiliateProfile.update({
    where: { id: profileId },
    data: { ownerUserId: targetUserId },
  });
  await emitStructuredAudit(session, {
    action: 'AFFILIATE_PROFILE.HANDOVER',
    target: 'affiliate-profile',
    targetId: profileId,
    meta: {
      kind: 'PROFILE',
      delta: [{ field: 'ownerUserId', before: previousOwnerId, after: targetUserId }],
      extras: {
        profileCode: profile.profileCode,
        fromUserId: previousOwnerId,
        toUserId: targetUserId,
        workspaceId: profile.workspaceId,
      },
    },
    ip,
  }, tx as unknown);
  return { ok: true, fromUserId: previousOwnerId, toUserId: targetUserId };
}

/**
 * R-M2: on User deactivate (users/[id] status→DISABLED), reassign every
 * AffiliateProfile owned by that user to the workspace's return target
 * (single LEADER, else FOUNDER) — one target per workspace. Called INSIDE
 * the same $transaction as the User.update, so failure rolls back the deactivate.
 * Audit rows use action AFFILIATE_PROFILE.RETURN.
 *
 * Returns per-workspace tallies for the caller to surface in SHIP debug output.
 */
export async function returnProfilesOfUser(
  tx: TxClient,
  session: Session,
  ownerUserId: number,
  ip: string | null,
): Promise<Array<{ workspaceId: number; targetUserId: number | null; count: number; reason: 'ok' | 'no-target' }>> {
  const profiles = await tx.affiliateProfile.findMany({
    where: { ownerUserId, status: 'ACTIVE' },
    select: { id: true, workspaceId: true, profileCode: true },
  });
  if (profiles.length === 0) return [];
  // Group by workspaceId — resolve one target per workspace.
  const byWs = new Map<number, Array<{ id: number; profileCode: string }>>();
  for (const p of profiles) {
    if (!byWs.has(p.workspaceId)) byWs.set(p.workspaceId, []);
    byWs.get(p.workspaceId)!.push({ id: p.id, profileCode: p.profileCode });
  }
  const results: Array<{ workspaceId: number; targetUserId: number | null; count: number; reason: 'ok' | 'no-target' }> = [];
  for (const [workspaceId, rows] of byWs) {
    const target = await resolveReturnTarget(tx, workspaceId);
    if (!target) {
      results.push({ workspaceId, targetUserId: null, count: rows.length, reason: 'no-target' });
      continue;
    }
    await tx.affiliateProfile.updateMany({
      where: { id: { in: rows.map((r) => r.id) } },
      data: { ownerUserId: target.userId },
    });
    for (const r of rows) {
      await emitStructuredAudit(session, {
        action: 'AFFILIATE_PROFILE.RETURN',
        target: 'affiliate-profile',
        targetId: r.id,
        meta: {
          kind: 'PROFILE',
          delta: [{ field: 'ownerUserId', before: ownerUserId, after: target.userId }],
          extras: {
            profileCode: r.profileCode,
            fromUserId: ownerUserId,
            toUserId: target.userId,
            targetRole: target.role,
            workspaceId,
            reason: 'owner-deactivated',
          },
        },
        ip,
      }, tx as unknown);
    }
    results.push({ workspaceId, targetUserId: target.userId, count: rows.length, reason: 'ok' });
  }
  return results;
}

// Re-export for callers that only need the tx-less variant of returnProfilesOfUser.
export async function returnProfilesOfUserFresh(
  session: Session,
  ownerUserId: number,
  ip: string | null,
) {
  return prisma.$transaction(async (tx) => returnProfilesOfUser(tx as unknown as TxClient, session, ownerUserId, ip));
}

// Types re-exported for door layer
export type HandoverResult =
  | { ok: true; fromUserId: number; toUserId: number }
  | { ok: false; error: string; status: number };
export type ReturnResult = Array<{ workspaceId: number; targetUserId: number | null; count: number; reason: 'ok' | 'no-target' }>;
// Prisma type unused directly here, but export keeps the module surface tidy for tests.
export type _PrismaAffiliateProfileWhere = Prisma.AffiliateProfileWhereInput;
