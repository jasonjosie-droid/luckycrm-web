import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import type { Session } from './auth';
import { getEffectiveRole } from './auth';
import { resolveEffectiveWorkspaceId } from './effective-workspace-lookup';
import { getActiveEmployeeId } from './employee-context';
// §K6-β3-b-2 · D225 · perCid là gate CƠ SỞ (baseline permission) trước
// cả canViewTeam. Nhập ở CỬA 1 (D170/D171 · wsId TỪ PHIÊN).
import { hasPermission } from './permissions/server';

// P2 (2026-08-02): Adds workspace-scoped isolation on top of role-based filtering.
// Everyone — including an elevated (isElevated) session — is scoped to their active
// workspace (from cookie, verified via membership).
// D464 (Block 2a · cross-tenant removal): removed the SYSTEM data-lens bypass
// ('all' → no ws filter; 'mine'/'pool' → system-root). Elevated no longer sees
// across tenants; it flows through the SAME membership-validated path below (the
// resolver already validates the cookie · effective-workspace-lookup). The view
// lens ('all'/'mine'/'pool') itself is Block 2b.
async function workspaceScopeFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput> {
  // HF-WS-SOURCE (D110b): nguồn wsId = `resolveEffectiveWorkspaceId(session)`
  // (đã validate cookie theo membership · D464 áp cho cả isElevated). Sentinel
  // `-1` và bước tra membership GIỮ NGUYÊN.
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
  if (!activeWs) return { id: { equals: -1 } }; // no active ws = block all
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true, role: true, canViewTeam: true },
  });
  if (!membership) return { id: { equals: -1 } };
  // Phase A (2026-08-03) — reveal-set OR primary ownership. Row is visible
  // when it lives in the active ws (P2 workspaceId flow) OR has been revealed
  // to it via LPP close-book (sharedWorkspaces contains activeWs). Composed
  // AND roleBasedFilter downstream, so role-scope still gates final visibility.
  return {
    OR: [
      { workspaceId: activeWs },
      { sharedWorkspaces: { has: activeWs } },
    ],
  };
}

// §K6-β3-b-2 · D206 · D225 (24/08): perCid là gate CƠ SỞ, canViewTeam gate GRAIN.
//   !perCid ⇒ { id: -1 } (fail-safe · D225 Nghĩa A — kể cả canViewTeam=true
//              vẫn KHÔNG thấy CID nào)
//   canViewTeam=true ⇒ whole workspace (D206 · áp cho LEADER và STAFF thống
//                       nhất — XOÁ nhánh LEADER auto-pass trước D206)
//   canViewTeam=false ⇒ own-CID (ownerUserId=self OR assignedEmployee=self)
// D464 (Block 2a): XOÁ nhánh `if (session.isElevated) return {}` — elevated bị
// role-gate như mọi người (FOUNDER member vẫn whole-ws qua canViewTeam), AND
// với own-ws filter ⇒ không bao giờ nới sight, chỉ siết cạnh non-FOUNDER.
// Không còn nhánh `if (wsRole && hasAtLeast(wsRole,'LEADER')) return {}` —
// Founder trước D206 auto qua đây; nay Founder phải có canViewTeam=true qua
// Membership (mặc định seed đúng cho FOUNDER).
async function roleBasedFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput> {
  // (1) 🟥 D225 · perCid là gate CƠ SỞ. Không perCid ⇒ không thấy CID nào,
  // BẤT KỂ wsRole hay canViewTeam. Cùng khuôn fail-safe { id: -1 } của
  // membership missing. CẤM đặt sau getEffectiveRole — thứ tự này là bất
  // biến D225 (đứng ĐẦU, TRƯỚC mọi tra ws/membership).
  const hasPerCid = await hasPermission(session, 'perCid');
  if (!hasPerCid) return { id: { equals: -1 } };

  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return { id: { equals: -1 } };

  // (2) 🟥 D206 · XOÁ LEADER auto-pass. canViewTeam áp cho MỌI wsRole
  // ∈ {LEADER, STAFF}. (D464: không còn SYSTEM bypass ở đầu hàm.) CẤM cook
  // thêm dòng `if (wsRole && hasAtLeast(wsRole, 'LEADER')) return {}`
  // — đó là vi phạm D206 GUARD.
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: wsId } },
    select: { canViewTeam: true },
  });

  // (3) canViewTeam=true ⇒ toàn workspace.
  if (membership?.canViewTeam) return {};

  // (4) canViewTeam=false ⇒ own-CID (ownerUserId=self OR assignedEmployee=self).
  const empId = await getActiveEmployeeId(session);
  return ownCidWhere({ userId: session.sub, employeeId: empId });
}

// §CHOT-SO-SERVER (2026-08-28 · D278 GUARD) — predicate own-CID EXPORT MỘT LẦN.
// Trước đây `roleBasedFilter` inline OR-clause ở nhánh (5); D278 mở cửa gỡ khoá
// chốt sổ cho STAFF sở hữu CID, cửa đó CẤM viết ownership câu THỨ HAI (RULE-3).
// Ai cần trả lời "user X có sở hữu CID này không" ⇒ compose filter này rồi
// findFirst — KHÔNG chép hai dòng OR vào helper mới.
//
// Hình dạng: OR của các nhánh sở hữu.
//   - ownerUserId = user            (P-R3 · sync-owner-first)
//   - assignedEmployeeId = employee (K1 · assignment)
// `employeeId` null ⇒ chỉ còn nhánh ownerUserId — vẫn hợp lệ.
export function ownCidWhere({
  userId,
  employeeId,
}: {
  userId: number;
  employeeId: number | null;
}): Prisma.GoogleAdsAccountWhereInput {
  const or: Prisma.GoogleAdsAccountWhereInput[] = [{ ownerUserId: userId }];
  if (employeeId != null) or.push({ assignedEmployeeId: employeeId });
  return { OR: or };
}

export async function visibleAccountsFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput> {
  const [wsFilter, roleFilter] = await Promise.all([
    workspaceScopeFilter(session),
    roleBasedFilter(session),
  ]);
  // Combine wsFilter AND roleFilter. If role returns block sentinel, keep it.
  // (D464: workspaceScopeFilter no longer returns null — the SYSTEM
  // "role-only, no ws filter" cross-tenant path is gone.)
  return { AND: [wsFilter, roleFilter] };
}

export async function visibleCidList(session: Session): Promise<string[] | null> {
  const where = await visibleAccountsFilter(session);
  if (Object.keys(where).length === 0) return null;
  const list = await prisma.googleAdsAccount.findMany({ where, select: { cid: true } });
  return list.map((a) => a.cid);
}

// P-C (2026-08-02): IDOR / CID-enumeration guard. True only if `cid` is visible to
// the session under full visibility rules (workspace membership + role + ownership).
// Use before any findUnique/update/analyze keyed by a caller-supplied cid.
// Replaces raw-cookie checks that trusted an unvalidated workspace cookie.
export async function isCidVisible(session: Session, cid: string): Promise<boolean> {
  const filter = await visibleAccountsFilter(session);
  const acc = await prisma.googleAdsAccount.findFirst({ where: { AND: [{ cid }, filter] }, select: { id: true } });
  return !!acc;
}

// P2.C (2026-08-03): Employee/Project workspace filters. SYSTEM bypass = {}.
// Non-SYSTEM: scope by active workspace cookie. No active ws → { id: -1 } sentinel.
// HF-WS-SOURCE (D110b): CHỈ đổi nguồn wsId — sentinel -1 và tra membership GIỮ NGUYÊN.
export async function visibleEmployeesFilter(session: Session): Promise<Prisma.EmployeeWhereInput> {
  // D464 (Block 2a): elevated flows through the membership-validated path — no
  // SYSTEM all-tenant / system-root bypass.
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
  if (!activeWs) return { id: { equals: -1 } };
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true },
  });
  if (!membership) return { id: { equals: -1 } };
  return { workspaceId: activeWs };
}

// K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D411 · R-M1 · GUARD ARCH §2.3)
// Scope of AffiliateProfile rows a session may see. Server-only — never accept
// a client-supplied workspaceId, role or ownerUserId. Ladder D179:
//   • FOUNDER : every profile in the active workspace
//   • LEADER  : own profiles + profiles owned by any STAFF in the same workspace
//               (no manager graph exists — D359 dropped Team scope; every STAFF
//               in the ws is treated as managed by every LEADER of that ws · R-M1)
//   • STAFF   : only their own profiles (ownerUserId = session.sub)
//   • SYSTEM  : D464 (Block 2a) — no cross-tenant bypass; scoped to own
//               membership like FOUNDER (via the resolver-validated wsId).
// Non-membership resolves to { id: -1 } sentinel (matches sibling filters, HF-WS-SOURCE D110b).
export async function visibleProfilesFilter(session: Session): Promise<Prisma.AffiliateProfileWhereInput> {
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
  if (!activeWs) return { id: { equals: -1 } };
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true, role: true },
  });
  if (!membership) return { id: { equals: -1 } };
  // FOUNDER (or higher) sees all workspace profiles.
  if (membership.role === 'FOUNDER') return { workspaceId: activeWs };
  // LEADER sees own + any STAFF-in-ws (no manager graph · R-M1).
  if (membership.role === 'LEADER') {
    return {
      AND: [
        { workspaceId: activeWs },
        {
          OR: [
            { ownerUserId: session.sub },
            {
              owner: {
                memberships: {
                  some: { workspaceId: activeWs, role: 'STAFF' },
                },
              },
            },
          ],
        },
      ],
    };
  }
  // STAFF (default) sees only own.
  return { AND: [{ workspaceId: activeWs }, { ownerUserId: session.sub }] };
}

// go-live-3f X1b (2026-08-03): Department scoped per-workspace.
// HF-WS-SOURCE (D110b): CHỈ đổi nguồn wsId — sentinel -1 và tra membership GIỮ NGUYÊN.
export async function visibleDepartmentsFilter(session: Session): Promise<Prisma.DepartmentWhereInput> {
  // D464 (Block 2a): elevated flows through the membership-validated path — no
  // SYSTEM all-tenant / system-root bypass.
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
  if (!activeWs) return { id: { equals: -1 } };
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true },
  });
  if (!membership) return { id: { equals: -1 } };
  return { workspaceId: activeWs };
}
