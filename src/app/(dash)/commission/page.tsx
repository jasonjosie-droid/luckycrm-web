import { prisma } from '@/lib/db';
import { requireRole, getEffectiveRole, hasAtLeast } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { earnedMonthOf } from '@/lib/analytics/earned-month';
import CommissionClient from './CommissionClient';

export const dynamic = 'force-dynamic';

export default async function CommissionPage() {
  const session = await requireRole('STAFF');

  // L-4 MED-1 (2026-08-05) · Manual entry form is LEADER+ only (server enforces
  // 403 at /api/commission/manual). Compute here and pass down so non-LEADER
  // simply doesn't see the section — cleaner than showing a form that always
  // 403s on submit. XLSX/Sheets sync remain STAFF-visible.
  // K6-α V5 · 1 nguồn evaluateWsRole (D92a) cho LEADER gate — bỏ inline pattern (RULE-3).
  const { allowed: canManualEntry } = await evaluateWsRole(session, 'LEADER');
  // K3b V3 · D85 · Bulk-sell (tick N dòng → điền tỷ giá + ngày bán) = FOUNDER+.
  // Server 403s at /api/commission/bulk-sell; UI cũng ẩn cho gọn.
  // Giữ inline vì canBulkSell dùng 'FOUNDER' (ngoài scope V5 · gom 'LEADER' pattern).
  // K6-β có thể mở rộng evaluateWsRole gate cho FOUNDER cùng khuôn khi thêm consumer thứ hai.
  const { wsRole } = await getEffectiveRole(session);
  const canBulkSell = !!wsRole && hasAtLeast(wsRole, 'FOUNDER'); // D458 STRICT: FOUNDER by real membership rank

  // P-B.3b: scope every commission read to the active workspace. undefined = system
  // 'all' lens (no filter); a number scopes; -1 (no active ws) blocks all — fail-safe.
  const wsId = await scopeWorkspaceId(session);
  const wsWhere = { workspaceId: wsId };

  // Recent commissions — sort by entryDate DESC so newest kỳ shows first.
  // Note: keep sorting by createdAt for import batch grouping intuition, but
  // exposed columns include earnedMonth for the N2 view.
  const recent = await prisma.commissionEntry.findMany({
    where: wsWhere,
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      offer: { select: { offerName: true, affiliateNetwork: true, landingDomain: true } },
      currencyRef: { select: { code: true } }, // K3b V4 · SoT đơn vị (song song `currency` legacy)
    },
  });

  // K3b V6-f · D-gate `feedback_data_gate_needs_a_writer` · người ĐỌC counter unresolved.
  // Đếm dòng chưa gán `currencyId` (nhập trước K3b hoặc mã ngoài Currency table).
  const unresolvedCount = await prisma.commissionEntry.count({
    where: { ...wsWhere, currencyId: null },
  });

  // K4a-REMIND (2026-08-30) · counter chống-im-lặng (D127b khuôn). Đếm dòng
  // PENDING mà chưa điền expectedAt ⇒ báo cho LEADER+ biết còn bao nhiêu row
  // đang "trống lịch dự kiến" — không có cột này thì alert 3-ngày không có
  // căn cứ để bắn. Gate theo canManualEntry: LEADER+ mới thấy (D226 khuôn ·
  // STAFF không có commission write perm ⇒ counter cũng không cần thấy).
  const pendingMissingExpectedCount = canManualEntry
    ? await prisma.commissionEntry.count({
        where: { ...wsWhere, status: 'PENDING', expectedAt: null },
      })
    : 0;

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
      <h1 className="text-2xl font-strong mb-1">Commission</h1>
      <p className="muted text-sm mb-6">
        Import commission từ affiliate network qua XLSX. Auto-detect duplicate. Group theo offer.
      </p>
      <CommissionClient
        canManualEntry={canManualEntry}
        canBulkSell={canBulkSell}
        unresolvedCount={unresolvedCount}
        pendingMissingExpectedCount={pendingMissingExpectedCount}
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
          // K3b V1/V4 · currencyId + saleRateVnd + soldAt — 3 cột SoT của K3b.
          currencyId: r.currencyId,
          currencyCode: r.currencyRef?.code ?? null,
          saleRateVnd: r.saleRateVnd != null ? Number(r.saleRateVnd) : null,
          soldAt: r.soldAt ? r.soldAt.toISOString() : null,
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
