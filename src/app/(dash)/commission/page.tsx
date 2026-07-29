import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import CommissionClient from './CommissionClient';

export const dynamic = 'force-dynamic';

export default async function CommissionPage() {
  await requireRole('MEDIA_BUYER');

  // Recent commissions
  const recent = await prisma.commissionEntry.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      offer: { select: { offerName: true, affiliateNetwork: true, landingDomain: true } },
    },
  });

  // Offer summary
  const offerAgg = await prisma.commissionEntry.groupBy({
    by: ['affiliateOfferId', 'currency'],
    _sum: { grossAmount: true },
    _count: { _all: true },
  });
  const offers = await prisma.affiliateOffer.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });
  const offerMap = new Map(offers.map((o) => [o.id, o]));
  const offerSummary = offerAgg.map((a) => {
    const o = offerMap.get(a.affiliateOfferId);
    return {
      offerId: a.affiliateOfferId,
      offerName: o?.offerName || '(unknown)',
      network: o?.affiliateNetwork || null,
      currency: a.currency,
      totalGross: Number(a._sum.grossAmount || 0),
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
        recent={recent.map((r) => ({
          id: r.id,
          entryDate: r.entryDate,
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
