// K-ADS-SCANNER-UX-EXTRACT · D359 helper — role-scoped offer list for Ads Scanner picker.
//
// STAFF                     → assignedEmployeeId = self, scope='mine' only.
// LEADER | FOUNDER | SYSTEM → scope 'mine' | 'all' (default 'all'). Q90 dropped 'team'.
//
// Filters (unconditional): workspaceId, parentOfferId=NULL, landingDomain<>'',
// status NOT IN ('BLACKLISTED', 'DISABLED'). D359 GUARD.
//
// Employee lookup uses per-workspace query (go-live-3f X1d) — Membership has no employeeId col.

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { hasAtLeast } from '@/lib/auth';
import type { Session } from '@/lib/auth';

export type PickerScope = 'mine' | 'all';

export type PickerItem = {
  id: number;
  offerName: string;
  landingDomain: string;
  assignedEmployeeName: string | null;
};

export type PickerResult =
  | { ok: true; scope: PickerScope; allowed: PickerScope[]; items: PickerItem[]; countsByScope: { mine: number; all: number } }
  | { ok: false; reason: 'forbidden' | 'no-membership' };

export async function fetchScannerOffers(input: {
  session: Session;
  wsId: number;
  scope?: PickerScope | null;
}): Promise<PickerResult> {
  const { session, wsId } = input;

  // D464/D470 (HF-1): EVERY session — elevated included — must hold a real membership
  // in wsId; the rank below reads that membership (the old elevated skip left
  // membership=null and silently DENIED elevated Founders).
  const membership = await prisma.membership.findFirst({
    where: { userId: session.sub, workspaceId: wsId },
    select: { role: true },
  });
  if (!membership) return { ok: false, reason: 'no-membership' };

  const isPrivileged = membership != null && hasAtLeast(membership.role, 'LEADER'); // D458 STRICT: LEADER by real membership rank

  if (!isPrivileged && membership?.role !== 'STAFF') {
    return { ok: false, reason: 'forbidden' };
  }

  const allowed: PickerScope[] = isPrivileged ? ['mine', 'all'] : ['mine'];
  const defaultScope: PickerScope = isPrivileged ? 'all' : 'mine';
  const scope: PickerScope = input.scope && allowed.includes(input.scope) ? input.scope : defaultScope;

  const employee = await prisma.employee.findFirst({
    where: { workspaceId: wsId, userId: session.sub },
    select: { id: true },
  });
  const employeeId = employee?.id ?? -1;

  const baseWhere: Prisma.AffiliateOfferWhereInput = {
    workspaceId: wsId,
    parentOfferId: null,
    landingDomain: { not: '' },
    status: { notIn: ['BLACKLISTED', 'DISABLED'] },
  };

  const mineWhere: Prisma.AffiliateOfferWhereInput = { ...baseWhere, assignedEmployeeId: employeeId };

  const [countMine, countAll] = await Promise.all([
    prisma.affiliateOffer.count({ where: mineWhere }),
    isPrivileged
      ? prisma.affiliateOffer.count({ where: baseWhere })
      : prisma.affiliateOffer.count({ where: mineWhere }),
  ]);

  const where: Prisma.AffiliateOfferWhereInput = scope === 'all' && isPrivileged ? baseWhere : mineWhere;

  const rows = await prisma.affiliateOffer.findMany({
    where,
    include: {
      assignedEmployee: { select: { name: true } },
    },
    orderBy: { offerName: 'asc' },
  });

  return {
    ok: true,
    scope,
    allowed,
    items: rows.map((r) => ({
      id: r.id,
      offerName: r.offerName,
      landingDomain: r.landingDomain,
      assignedEmployeeName: r.assignedEmployee?.name ?? null,
    })),
    countsByScope: { mine: countMine, all: countAll },
  };
}
