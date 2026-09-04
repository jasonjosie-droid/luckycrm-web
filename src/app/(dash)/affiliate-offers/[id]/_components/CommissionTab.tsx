// IA/N1b-2 (2026-08-12) · Tab 4 · Commission
//
// §4.5g (chốt 12/08):
//   · 2 cột đã nhận / gồm dự kiến — TÁI DÙNG helper tính giống /commission
//     (:444-488 "Offers" block). Cùng 1 công thức, CẤM viết bản thứ hai.
//   · Nút "+ Entry" mở CommissionEntryForm (V0 tách sẵn) TẠI CHỖ — không nhảy
//     sang /commission (guard e canh import path).
//   · Form: prefill Offer name + readonly, gửi kèm offerId (N1a V1b-a nhận
//     `offerId` từ /api/commission/manual, ƯU TIÊN id hơn name).

import { prisma } from '@/lib/db';
import CommissionEntryForm from '@/components/commission/CommissionEntryForm';

export type CommissionTabProps = {
  offerId: number;
  offerName: string;
  canManualEntry: boolean;
};

type OfferSummaryRow = {
  currency: string;
  totalReceived: number;
  totalPending: number;
  entries: number;
};

/**
 * Tính 2 cột doanh thu theo luật §4.5f (rà từ CommissionClient.tsx:444-488):
 *   · totalReceived = SUM(grossAmount) khi status='RECEIVED' (chia tiền dùng cột này)
 *   · totalPending  = SUM(grossAmount) khi status IN (RECEIVED, PENDING, APPROVED)
 *
 * [HARD] CẤM viết công thức thứ hai — cùng formula với khối Offers ở /commission,
 * chỉ scope theo 1 offerId thay vì toàn workspace.
 */
async function loadOfferCommissionSummary(offerId: number): Promise<OfferSummaryRow[]> {
  const rows = await prisma.commissionEntry.findMany({
    where: { affiliateOfferId: offerId },
    select: { grossAmount: true, currency: true, status: true },
    take: 5000,
  });
  const byCcy = new Map<string, OfferSummaryRow>();
  for (const r of rows) {
    const ccy = (r.currency || 'USD').toUpperCase();
    const gross = Number(r.grossAmount);
    if (!Number.isFinite(gross)) continue;
    const entry = byCcy.get(ccy) ?? { currency: ccy, totalReceived: 0, totalPending: 0, entries: 0 };
    entry.entries += 1;
    if (r.status === 'RECEIVED') entry.totalReceived += gross;
    if (r.status === 'RECEIVED' || r.status === 'PENDING' || r.status === 'APPROVED') {
      entry.totalPending += gross;
    }
    byCcy.set(ccy, entry);
  }
  return [...byCcy.values()].sort((a, b) => b.totalPending - a.totalPending);
}

export async function CommissionTab({ offerId, offerName, canManualEntry }: CommissionTabProps) {
  const summary = await loadOfferCommissionSummary(offerId);
  const totalReceivedAll = summary.reduce((s, r) => s + r.totalReceived, 0);
  const totalPendingAll = summary.reduce((s, r) => s + r.totalPending, 0);

  return (
    <div className="space-y-4">
      {/* Panel doanh thu · 2 cột đã nhận / gồm dự kiến */}
      <section className="rounded-box border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative">
          <h2 className="text-sm font-semibold text-primary">Doanh thu commission</h2>
          <div className="text-xs text-secondary mt-0.5">
            <b>Đã nhận</b> = RECEIVED only · <b>Gồm dự kiến</b> = RECEIVED + PENDING + APPROVED.
            Chia tiền dùng cột &quot;Đã nhận&quot;.
          </div>
        </header>
        {summary.length === 0 ? (
          <div className="px-4 py-6 text-secondary text-sm text-center">
            Chưa có CommissionEntry cho offer này. Nhập dòng đầu ở form dưới.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="lp-table w-full text-sm">
              <thead>
                <tr className="bg-surface-raised text-secondary text-xs uppercase tracking-wide">
                  <th className="text-left px-4 py-2 font-medium">Currency</th>
                  <th
                    className="text-right px-4 py-2 font-medium"
                    title="RECEIVED only — chia tiền dùng cột này"
                  >
                    Lãi (đã nhận)
                  </th>
                  <th
                    className="text-right px-4 py-2 font-medium"
                    title="RECEIVED + PENDING + APPROVED"
                  >
                    Lãi (gồm dự kiến)
                  </th>
                  <th className="text-right px-4 py-2 font-medium">Entries</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((r) => (
                  <tr key={r.currency} className="border-t border-subtle">
                    <td className="px-4 py-2 font-mono">{r.currency}</td>
                    <td className="px-4 py-2 font-mono text-right tabular-nums">
                      {r.totalReceived.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-2 font-mono text-right tabular-nums">
                      {r.totalPending.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-2 font-mono text-right tabular-nums text-secondary">
                      {r.entries}
                    </td>
                  </tr>
                ))}
                {summary.length > 1 && (
                  <tr className="border-t border-decorative bg-surface-raised font-semibold">
                    <td className="px-4 py-2">Tổng (cộng ngoài trục — chỉ tham chiếu)</td>
                    <td className="px-4 py-2 font-mono text-right tabular-nums">
                      {totalReceivedAll.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-2 font-mono text-right tabular-nums">
                      {totalPendingAll.toLocaleString('en-US')}
                    </td>
                    <td className="px-4 py-2"></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Nút "+ Entry" mở form TẠI CHỖ — 1 component (CommissionEntryForm) */}
      {canManualEntry ? (
        <section className="rounded-box border border-decorative bg-surface-panel p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-sm font-semibold text-primary">＋ Entry mới</h2>
            <div className="text-xs text-secondary">
              Offer <b className="text-primary">{offerName}</b> · offerId cố định (server ưu tiên id hơn name)
            </div>
          </div>
          {/* [HARD] guard (e) canh: PHẢI import CommissionEntryForm từ path chuẩn.
              KHÔNG dán lại <input placeholder="Kỳ"> ⇒ đó là đẻ bản thứ hai
              (§4.5g chốt 3 · luật mẹ [[second-copy-always-drifts]]). */}
          <CommissionEntryForm pinnedOffer={{ offerId, offerName }} />
        </section>
      ) : (
        <div className="rounded-box border border-decorative bg-surface-panel p-4 text-secondary text-sm italic">
          Nhập tay 1 dòng commission dành cho LEADER+ (theo MED-1 · 2026-08-05).
        </div>
      )}
    </div>
  );
}
