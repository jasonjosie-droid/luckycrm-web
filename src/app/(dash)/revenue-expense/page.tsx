// IA v2 · N8 (2026-08-13) — Revenue & Expense v1 · bề mặt Finance MỚI.
//
// [HARD] HAI CỘT TIỀN KHÁC TRỤC — CẤM cộng/trừ ra "lãi" (BILLING_CANON §5):
//   · Expense    ← Expense.date   (ngày CHI thực tế, USD ưu tiên amountUsd)
//   · Commission ← CommissionEntry.earnedMonth (KỲ PHÁT SINH, N2 accrual,
//                  USD qua commissionRowUsd — cấm chép thân hàm; import chung
//                  với dashboard/rollup — [[project_lkcrm_money_principles_v1]])
//   · Ads (period) → TAG "chờ dữ liệu statement-period" (nguồn = khối P,
//                    AccountStatementPeriod, chưa cook). KHÔNG hiện 0, KHÔNG
//                    xấp xỉ (đúng luật per-click '—' của cockpit-D).
// Muốn P&L thật ⇒ Analytics Hub / Net Profit — có 2 hệ Cash/Accrual đúng canon.
//
// Nút `?` topic="billing-canon" cạnh tiêu đề (PLAN-IA §4.6 bảng · MỚI 2/4).
// ₫ hiển thị chỉ là DÒNG PHỤ dưới số USD ở dòng TỔNG (không currency toggle).
//
// [HARD] K1 · RBAC-SURFACE (2026-08-14) — trang gate LEADER+ (D28-REV: ẨN HOÀN
// TOÀN qua nav, hit trực tiếp URL → 403 + audit + Telegram SECURITY). Biểu thức
// gate import từ @/lib/rbac-gate — CẤM khai lại (RULE-3). CẤM dùng showMoney để
// gate — che tiền ≠ chặn trang ([[feedback_role_borrowing_antipattern]]).

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, type Role } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { recordRoleEscalation } from '@/lib/access-alert';
import { prisma } from '@/lib/db';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { commissionRowUsdWithCtx } from '@/lib/analytics/commission-usd';
import { getCommissionUsdContext } from '@/lib/analytics/commission-usd-context';
import { num } from '@/lib/format';
import ExplainButton from '@/components/ExplainButton';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LEADER_MIN: Role = 'LEADER';

const nfUsd = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nfVnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

function fmtUsd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const sign = v < 0 ? '-' : '';
  return `${sign}$${nfUsd.format(Math.abs(v))}`;
}
function fmtVnd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v === 0) return '—';
  return `${nfVnd.format(v)} ₫`;
}

// Sinh danh sách 12 tháng gần nhất theo tháng hiện tại (Asia/Bangkok compatible —
// dùng UTC month tránh lệch timezone; nội dung là "YYYY-MM" bucket, không cần tz).
function last12Months(): string[] {
  const now = new Date();
  const out: string[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    out.push(`${y}-${m}`);
  }
  return out;
}

export default async function RevenueExpensePage() {
  const session = await requireSession();
  const { allowed, wsRole } = await evaluateWsRole(session, LEADER_MIN);

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/revenue-expense',
      requiredRole: LEADER_MIN,
      actualRole: wsRole ?? session.role ?? 'MEMBER',
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <div className="rounded-xl border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Revenue &amp; Expense chỉ dành cho LEADER trở lên. Nếu cần quyền, liên hệ Owner workspace.
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-md border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const ws = await scopeWorkspaceId(session);

  const months = last12Months();
  const oldest = months[months.length - 1];
  const rangeFrom = `${oldest}-01`;
  const nextY = Number(months[0].slice(0, 4));
  const nextM = Number(months[0].slice(5, 7)) + 1;
  const rangeToNext = `${nextY + (nextM > 12 ? 1 : 0)}-${String(((nextM - 1) % 12) + 1).padStart(2, '0')}-01`;

  // Expense · trục ngày chi. amountUsd ưu tiên; VND raw amount cho dòng phụ tổng.
  const expenses = await prisma.expense.findMany({
    where: {
      date: { gte: rangeFrom, lt: rangeToNext },
      ...(ws !== undefined ? { workspaceId: ws } : {}),
    },
    select: { date: true, amount: true, amountUsd: true, currency: true },
  });

  // CommissionEntry · trục earnedMonth. USD qua helper CHUNG (import, không chép).
  const commissions = await prisma.commissionEntry.findMany({
    where: {
      earnedMonth: { in: months },
      ...(ws !== undefined ? { workspaceId: ws } : {}),
    },
    // K3b V5 · select 4 field mới cần cho ctx-path: currencyId + saleRateVnd + soldAt.
    select: { earnedMonth: true, grossAmount: true, currency: true, currencyId: true, saleRateVnd: true, soldAt: true },
  });

  // K3b V5 · Xây saleRateMap 1 lần per query — I/O layer, pass cho reducer thuần.
  // wsWhere phải KHỚP với where của findMany bên trên để saleRateMap suy từ CÙNG scope.
  const usdCtx = await getCommissionUsdContext(ws !== undefined ? { workspaceId: ws } : {});

  type Bucket = { expUsd: number; expVnd: number; commUsd: number; commVnd: number };
  const bucket: Record<string, Bucket> = Object.fromEntries(
    months.map((m) => [m, { expUsd: 0, expVnd: 0, commUsd: 0, commVnd: 0 }]),
  );

  for (const e of expenses) {
    const m = (e.date || '').slice(0, 7);
    if (!bucket[m]) continue;
    bucket[m].expUsd += num(e.amountUsd);
    if ((e.currency || '').toUpperCase() === 'VND') bucket[m].expVnd += num(e.amount);
  }
  for (const c of commissions) {
    const m = c.earnedMonth || '';
    if (!bucket[m]) continue;
    // K3b V5 · ctx-path: non-USD đã bán quy được, chưa bán/no-rate ⇒ 0 (không rớt USD-native).
    bucket[m].commUsd += commissionRowUsdWithCtx(c, usdCtx).usd;
    if ((c.currency || '').toUpperCase() === 'VND') bucket[m].commVnd += num(c.grossAmount);
  }

  const totalExpUsd = months.reduce((s, m) => s + bucket[m].expUsd, 0);
  const totalCommUsd = months.reduce((s, m) => s + bucket[m].commUsd, 0);
  const totalExpVnd = months.reduce((s, m) => s + bucket[m].expVnd, 0);
  const totalCommVnd = months.reduce((s, m) => s + bucket[m].commVnd, 0);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold">Revenue &amp; Expense</h1>
          <ExplainButton topic="billing-canon" />
        </div>
        <p className="muted text-sm mt-1">
          Bảng theo tháng · Expense trên trục ngày chi · Commission trên trục kỳ phát sinh (earnedMonth).
          Hai cột KHÁC TRỤC — không cộng/trừ thành lãi. P&amp;L thật ở Analytics Hub.
        </p>
      </div>

      <section className="rounded-xl border border-decorative bg-surface-panel p-4 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">Month</th>
              <th className="text-right px-2 py-2">Expense (chi tiêu · USD)</th>
              <th className="text-right px-2 py-2">Commission (earnedMonth · USD)</th>
              <th className="text-right px-2 py-2">Ads (period)</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => {
              const b = bucket[m];
              return (
                <tr key={m} className="border-b border-decorative last:border-0">
                  <td className="text-left px-2 py-1.5 tabular-nums">{m}</td>
                  <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(b.expUsd)}</td>
                  <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(b.commUsd)}</td>
                  <td className="text-right px-2 py-1.5">
                    <span className="inline-flex items-center rounded-full border border-decorative bg-surface-raised px-2 py-0.5 text-xs text-secondary italic">
                      chờ dữ liệu statement-period
                    </span>
                  </td>
                </tr>
              );
            })}
            <tr className="font-semibold">
              <td className="text-left px-2 py-2">Tổng 12 tháng</td>
              <td className="text-right px-2 py-2 tabular-nums">
                <div>{fmtUsd(totalExpUsd)}</div>
                <div className="muted text-xs font-normal">{fmtVnd(totalExpVnd)}</div>
              </td>
              <td className="text-right px-2 py-2 tabular-nums">
                <div>{fmtUsd(totalCommUsd)}</div>
                <div className="muted text-xs font-normal">{fmtVnd(totalCommVnd)}</div>
              </td>
              <td className="text-right px-2 py-2 text-secondary italic text-xs">—</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}
