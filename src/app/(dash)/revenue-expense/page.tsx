// IA/N2a (2026-08-12) — STUB. Trang thật do N8 dựng (EXECUTOR §13):
// bảng theo tháng từ Expense.date + CommissionEntry.earnedMonth · cột
// "Ads (period)" hiện tag chờ dữ liệu khối P · nút ? billing-canon. Stub
// tồn tại để guard N2a (e) "mọi href trong SECTIONS có page.tsx thật"
// qua — cùng pattern N0 stub /projects chờ N1b. KHÔNG số liệu prod.

import { requireSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function RevenueExpenseStub() {
  await requireSession();
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-2xl font-semibold mb-3">Revenue &amp; Expense</h1>
      <p className="text-sm opacity-70">
        Bảng Thu-Chi tháng đang được dựng lại (N8).
      </p>
    </main>
  );
}
