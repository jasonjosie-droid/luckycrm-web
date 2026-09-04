// IA/N1b-2 (2026-08-12) · Tab 5 · Cashflow (read-only v1)
//
// §4.5 hàng 5:
//   · Expense (affiliateOfferId schema:1454) + CampaignTopup (:1470) theo offer
//   · KHÔNG form nhập — nhập vẫn ở /treasury (P6). Model có sẵn, không thêm mới.

import { prisma } from '@/lib/db';

export type CashflowTabProps = {
  offerId: number;
  workspaceIds: number[];
};

// Expense.date + CampaignTopup.date là String "YYYY-MM-DD" (schema:1431, 1454).
function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  return d.slice(0, 10);
}

function fmtMoney(n: number | null | undefined, ccy: string | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${ccy ? ccy + ' ' : ''}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

export async function CashflowTab({ offerId, workspaceIds }: CashflowTabProps) {
  const [expenses, topups] = await Promise.all([
    prisma.expense.findMany({
      where: {
        affiliateOfferId: offerId,
        ...(workspaceIds.length ? { workspaceId: { in: workspaceIds } } : {}),
      },
      select: {
        id: true,
        date: true,
        category: true,
        description: true,
        amount: true,
        currency: true,
      },
      orderBy: { date: 'desc' },
      take: 100,
    }),
    prisma.campaignTopup.findMany({
      where: {
        affiliateOfferId: offerId,
        ...(workspaceIds.length ? { workspaceId: { in: workspaceIds } } : {}),
      },
      select: {
        id: true,
        date: true,
        cid: true,
        amount: true,
        currency: true,
        note: true,
      },
      orderBy: { date: 'desc' },
      take: 100,
    }),
  ]);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Expense theo offer */}
      <section className="rounded-box border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative">
          <h2 className="text-sm font-semibold text-primary">
            Expense · <span className="text-secondary font-normal">{expenses.length}</span>
          </h2>
          <div className="text-xs text-secondary mt-0.5">
            Chi phí attributed cho offer. Nhập ở <code>/treasury</code>.
          </div>
        </header>
        {expenses.length === 0 ? (
          <div className="px-4 py-6 text-center text-secondary text-sm">Chưa có expense.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="lp-table w-full text-sm">
              <thead>
                <tr className="bg-surface-raised text-secondary text-xs uppercase tracking-wide">
                  <th className="text-left px-3 py-2 font-medium">Date</th>
                  <th className="text-left px-3 py-2 font-medium">Category</th>
                  <th className="text-left px-3 py-2 font-medium">Description</th>
                  <th className="text-right px-3 py-2 font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id} className="border-t border-subtle">
                    <td className="px-3 py-2 text-xs text-secondary">{fmtDate(e.date)}</td>
                    <td className="px-3 py-2 text-secondary text-xs">{e.category ?? '—'}</td>
                    <td className="px-3 py-2 text-sm">{e.description ?? '—'}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">
                      {fmtMoney(e.amount == null ? null : Number(e.amount), e.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CampaignTopup theo offer */}
      <section className="rounded-box border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative">
          <h2 className="text-sm font-semibold text-primary">
            Campaign Topup · <span className="text-secondary font-normal">{topups.length}</span>
          </h2>
          <div className="text-xs text-secondary mt-0.5">
            Nạp tiền CID cho offer. Nhập ở <code>/treasury</code>.
          </div>
        </header>
        {topups.length === 0 ? (
          <div className="px-4 py-6 text-center text-secondary text-sm">Chưa có topup.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="lp-table w-full text-sm">
              <thead>
                <tr className="bg-surface-raised text-secondary text-xs uppercase tracking-wide">
                  <th className="text-left px-3 py-2 font-medium">Date</th>
                  <th className="text-left px-3 py-2 font-medium">CID</th>
                  <th className="text-right px-3 py-2 font-medium">Amount</th>
                  <th className="text-left px-3 py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody>
                {topups.map((t) => (
                  <tr key={t.id} className="border-t border-subtle">
                    <td className="px-3 py-2 text-xs text-secondary">{fmtDate(t.date)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{t.cid ?? '—'}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">
                      {fmtMoney(t.amount == null ? null : Number(t.amount), t.currency)}
                    </td>
                    <td className="px-3 py-2 text-xs text-secondary">{t.note ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
