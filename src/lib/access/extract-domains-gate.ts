// K-ADS-SCANNER-UX-EXTRACT · D363 gate — STAFF can trigger Extract All for own-assigned advertisers.
//
// Fix H3 vs D359: D359 gives STAFF a dropdown of offers assigned to self → they can scan →
// but original checkCrawlApiRole('trigger') = LEADER+ chặn STAFF khỏi extract. Contradicts spirit.
//
// Rule:
//   FOUNDER | LEADER (member of wsId) → allowed (workspace-wide)
//   STAFF                             → allowed only for advertisers whose creatives have landingDomain
//                                       in AffiliateOffer WHERE workspaceId=session.ws AND assignedEmployeeId=self.
//   else                             → deny
//
// D464 (Block 2a): removed the SYSTEM cross-ws bypass — an elevated session is
// gated by its REAL membership in wsId like everyone (no all-workspace trigger
// without membership). D458 (Block 2b): elevated resolves to its real membership
// rank — no SYSTEM tier above FOUNDER; elevated powers gate via requireElevated.
// K5 anchor: khuôn 3-branch from src/lib/access.ts roleBasedFilter.

import { prisma } from '@/lib/db';
import { hasAtLeast } from '@/lib/auth';
import type { Session } from '@/lib/auth';

export type ExtractGateResult =
  | { ok: true; scope: 'workspace' }
  | { ok: true; scope: 'own'; allowedAdvertiserIds: string[] }
  | { ok: false; reason: 'forbidden' | 'invalid-input' | 'no-employee' };

/**
 * Decide whether `session` may trigger Extract All for the requested `advertiserIds`.
 * For STAFF: returns the intersection of requested vs assigned-to-self.
 * Empty request array from LEADER+ means "whole workspace" — returns scope='workspace'.
 */
export async function checkExtractDomainsRole(
  session: Session,
  wsId: number,
  advertiserIds: string[] | null | undefined,
): Promise<ExtractGateResult> {
  // D464 (Block 2a): no SYSTEM bypass — elevated is gated by its real membership
  // in wsId below (FOUNDER/LEADER member → workspace scope; non-member → forbidden).

  // Resolve effective role for the active workspace.
  const membership = await prisma.membership.findFirst({
    where: { userId: session.sub, workspaceId: wsId },
    select: { role: true },
  });
  if (!membership) return { ok: false, reason: 'forbidden' };

  if (hasAtLeast(membership.role, 'LEADER')) {
    return { ok: true, scope: 'workspace' };
  }

  if (membership.role !== 'STAFF') return { ok: false, reason: 'forbidden' };

  // go-live-3f X1d: Employee is per-workspace × user, not on Membership.
  const employee = await prisma.employee.findFirst({
    where: { workspaceId: wsId, userId: session.sub },
    select: { id: true },
  });
  if (!employee) return { ok: false, reason: 'no-employee' };
  const employeeId = employee.id;

  const requested = Array.isArray(advertiserIds)
    ? advertiserIds.map((s) => String(s ?? '').trim()).filter(Boolean)
    : [];
  if (requested.length === 0) {
    // STAFF must scope explicitly; empty means "workspace" which STAFF can't do.
    return { ok: false, reason: 'invalid-input' };
  }

  // Find distinct advertiserIds in AdCreative whose landingDomain matches any offer assigned to STAFF.
  const rows = await prisma.$queryRaw<Array<{ advertiserId: string }>>`
    SELECT DISTINCT c."advertiserId"
    FROM "AdCreative" c
    INNER JOIN "AffiliateOffer" o
      ON LOWER(c."domain") = LOWER(o."landingDomain")
    WHERE o."workspaceId" = ${wsId}
      AND o."assignedEmployeeId" = ${employeeId}
      AND o."parentOfferId" IS NULL
      AND o."status" NOT IN ('BLACKLISTED', 'DISABLED')
      AND o."landingDomain" <> ''
      AND c."advertiserId" = ANY(${requested})
  `;
  const allowed = new Set(rows.map((r) => r.advertiserId));
  const allowedAdvertiserIds = requested.filter((a) => allowed.has(a));

  if (allowedAdvertiserIds.length === 0) return { ok: false, reason: 'forbidden' };
  return { ok: true, scope: 'own', allowedAdvertiserIds };
}
