import { prisma } from '@/lib/db';
import { requireRole, getEffectiveRole, hasAtLeast } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { earnedMonthOf } from '@/lib/analytics/earned-month';
import CommissionClient from './CommissionClient';

export const dynamic = 'force-dynamic';

export default async function CommissionPage() {
  const session = await requireRole('MEDIA_BUYER');

  // L-4 MED-1 (2026-08-05) · Manual entry form is LEADER+ only (server enforces
  // 403 at /api/commission/manual). Compute here and pass down so non-LEADER
  // simply doesn't see the section — cleaner than showing a form that always
  // 403s on submit. XLSX/Sheets sync remain MEDIA_BUYER-visible.
  const { wsRole } = await getEffectiveRole(session);
  const canManualEntry = session.isSystem || (!!wsRole && hasAtLeast(wsRole, 'LEADER'));

  // P-B.3b: scope every commission read to the active workspace. undefined = system
  // 'all' lens (no filter); a number scopes; -1 (no active ws) blocks all — fail-safe.
  const wsId = await scopeWorkspaceId(session);
  const wsWhere = wsId === undefined ? {} : { workspaceId: wsId };

  // Recent commissions — sort by entryDate DESC so newest kỳ shows first.
  // Note: keep sorting by createdAt for import batch grouping intuition, but
  // exposed columns include earnedMonth for the N2 view.
  const recent = await prisma.commissionEntry.findMany({
    where: wsWhere,
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      offer: { select: { offerName: true, affiliateNetwork: true, landingDomain: true } },
    },
  });

  // L-4 N4 · Offer summary now splits totalGross into two columns:
  //   totalReceived = sum(grossAmount) WHERE status = 'RECEIVED'
  //   totalPending  = sum(grossAmount) WHERE status IN ('RECEIVED','PENDING','APPROVED')
  // DECLINED never counted. Compute via 2-pass groupBy so PENDING and RECEIVED
  // buckets stay separate (Postgres groupBy needs status in the by clause).
  const [aggReceived, aggPending] = await Promise.all([
    prisma.commissionEntry.groupBy({
      by: ['affiliateOfferId', 'currency'],
      where: { ...wsWhere, status: 'RECEIVED' },
      _sum: { grossAmount: true },
      _count: { _all: true },
    }),
    prisma.commissionEntry.groupBy({
      by: ['affiliateOfferId', 'currency'],
      where: { ...wsWhere, status: { in: ['RECEIVED', 'PENDING', 'APPROVED'] } },
      _sum: { grossAmount: true },
      _count: { _all: true },
    }),
  ]);
  const receivedMap = new Map<string, { gross: number; count: number }>();
  for (const a of aggReceived) {
    receivedMap.set(`${a.affiliateOfferId}|${a.currency}`, {
      gross: Number(a._sum.grossAmount || 0),
      count: a._count._all,
    });
  }
  const offers = await prisma.affiliateOffer.findMany({
    where: wsWhere,
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });
  const offerMap = new Map(offers.map((o) => [o.id, o]));
  const offerSummary = aggPending.map((a) => {
    const o = offerMap.get(a.affiliateOfferId);
    const rec = receivedMap.get(`${a.affiliateOfferId}|${a.currency}`);
    return {
      offerId: a.affiliateOfferId,
      offerName: o?.offerName || '(unknown)',
      network: o?.affiliateNetwork || null,
      currency: a.currency,
      // N4 · Two columns. Chia tiền Founder CHỈ dùng totalReceived.
      totalReceived: rec?.gross ?? 0,
      totalPending: Number(a._sum.grossAmount || 0),
      entries: a._count._all,
    };
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Commission</h1>
      <p className="muted text-sm mb-6">
        Import commission từ affiliate network qua XLSX. Auto-detect duplicate. Group theo offer.
      </p>
      <CommissionClient
        canManualEntry={canManualEntry}
        recent={recent.map((r) => ({
          id: r.id,
          entryDate: r.entryDate,
          // L-4 N2 · Earned-month accounting axis. Fallback: monthOf(entryDate) - 1.
          earnedMonth: earnedMonthOf({ earnedMonth: r.earnedMonth, entryDate: r.entryDate }),
          receivedAt: r.receivedAt ? r.receivedAt.toISOString() : null,
          status: r.status,
          backfilled: r.backfilled,
          offerName: r.offer.offerName,
          network: r.offer.affiliateNetwork,
          landingDomain: r.offer.landingDomain,
          grossAmount: Number(r.grossAmount),
          currency: r.currency,
          matchedCid: r.matchedCid,
          importSource: r.importSource,
          createdAt: r.createdAt.toISOString(),
          notes: r.notes,
        }))}
        offerSummary={offerSummary}
      />
    </div>
  );
}
