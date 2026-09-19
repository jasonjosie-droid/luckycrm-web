// P6 Treasury — Business logic layer (service.ts).
// Aggregation + reconciliation across FundContribution / Expense / CampaignTopup / CommissionEntry.

import { prisma } from '@/lib/db';
import { fetchWiseRate } from '@/lib/util/wise-currency';
import type { CashFlowSummary } from './types';
import { computeFundKpiVnd } from './fund-kpi-vnd.mjs';

// D142 · HF-FUND-KPI-VND (18/08) · lần thứ BA của bệnh "quy đổi thất bại ⇒ 0":
//   commission-usd (PLAN §0) → topup non-USD (K3a-v2 V-FIX-2) → nay Fund KPI.
// Chốt: `amountToUsd` trả `number | null` — null = "không quy đổi được" — để
// TSC canh mọi caller phải xử lý tường minh (loại + đếm). 🟥 CẤM `?? 0` / `|| 0`
// ở call-site (đó là tái tạo đúng con bệnh). Cùng tinh thần D99 vế 1 (cưỡng
// chế ở tầng dưới, không nhờ người nhớ).
//
// V-FIX-2 (D86 · E8): CẤM suy đoán USDT/USDC neo 1:1 với USD.
// Precise VND accounting cho CampaignTopup dùng `rateOfMonth` (V3) — không đi
// qua path này. Contribs/Expenses/FundContribution vẫn giữ đường quy đổi cũ
// qua `rateUsd` (VND/USD) do caller nhập tay — legacy accounting path, không
// thuộc scope K3a.
export function amountToUsd(amount: number, currency: string, rateUsd: number | null): number | null {
  if (currency === 'USD') return amount;                        // đơn vị duy nhất được phép 1:1 với USD
  if (!rateUsd || rateUsd === 0) return null;                   // 🟥 CẤM `?? 0` ở caller — loại + đếm
  return amount / rateUsd;                                      // rate=VND/USD, amount(VND)/rate=USD
}

// Cash-flow summary xuyên toàn workspace hoặc theo range date.
// Returns aggregates in USD (base normalize) + VND (D142 · Tầng 0 KPI dùng) +
// breakdown per currency for audit.
export async function cashFlowSummary(opts: {
  workspaceId?: number | null;
  dateFrom?: string;
  dateTo?: string;
} = {}): Promise<CashFlowSummary> {
  const dateFilter = opts.dateFrom || opts.dateTo ? {
    ...(opts.dateFrom ? { gte: opts.dateFrom } : {}),
    ...(opts.dateTo ? { lte: opts.dateTo } : {}),
  } : undefined;

  const [contribs, expenses, topups, commissions] = await Promise.all([
    prisma.fundContribution.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(dateFilter ? { date: dateFilter } : {}),
      },
      select: { date: true, amount: true, currency: true, rateUsd: true },
    }),
    prisma.expense.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(dateFilter ? { date: dateFilter } : {}),
      },
      select: { date: true, amount: true, currency: true, amountUsd: true, rateUsd: true },
    }),
    prisma.campaignTopup.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(dateFilter ? { date: dateFilter } : {}),
      },
      // K3a-v2: amountUsd/feeAmount dropped; rateUsd renamed. amount now = lượng ĐÍCH (Quỹ Ads).
      select: { date: true, amount: true, currency: true, rateVndPerUnit: true, amountSource: true },
    }),
    prisma.commissionEntry.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(dateFilter ? { entryDate: dateFilter } : {}),
      },
      select: { entryDate: true, grossAmount: true, currency: true },
    }),
  ]);

  // Roll up per-currency + USD normalized.
  const currencyBreakdown: Record<string, { contributions: number; expenses: number; topups: number }> = {};
  const bump = (curr: string, key: 'contributions' | 'expenses' | 'topups', amount: number) => {
    if (!currencyBreakdown[curr]) currencyBreakdown[curr] = { contributions: 0, expenses: 0, topups: 0 };
    currencyBreakdown[curr][key] += amount;
  };

  let totalContributionsUsd = 0;
  let totalExpensesUsd = 0;
  let totalTopupsUsd = 0;
  let totalCommissionsUsd = 0;
  // V-FIX-2 · đếm dòng topup KHÔNG quy được về USD (currency ≠ 'USD' + không có rate USD giá vốn).
  // Trước đây bí mật neo USDT/USDC = USD 1:1 (E8 cửa sau) → nay hiện lên để người dùng biết
  // có bao nhiêu USDT/EUR/GBP … chưa được đưa vào totalTopupsUsd.
  const topupsNonUsdByCurrency: Record<string, number> = {};
  // D142 · V2 · dùng lại KHUÔN topupsNonUsdByCurrency (RULE-3 · CẤM bộ đếm thứ hai)
  // cho contribs/expenses — cùng shape Record<currency, native amount>.
  const contributionsNonUsdByCurrency: Record<string, number> = {};
  const expensesNonUsdByCurrency: Record<string, number> = {};

  for (const c of contribs) {
    const amt = Number(c.amount);
    const usd = amountToUsd(amt, c.currency, c.rateUsd ? Number(c.rateUsd) : null);
    if (usd == null) {
      contributionsNonUsdByCurrency[c.currency] = (contributionsNonUsdByCurrency[c.currency] ?? 0) + amt;
    } else {
      totalContributionsUsd += usd;
    }
    bump(c.currency, 'contributions', amt);
  }
  for (const e of expenses) {
    const amt = Number(e.amount);
    // 🟥 D142(c) · TERNARY GIỮ NGUYÊN: `amountUsd` là dữ liệu người dùng nhập ở
    // api/treasury/expense/route.ts:45 (đã qua `positiveAmount`), KHÔNG PHẢI kết
    // quả của `amountToUsd` ⇒ `null` từ `amountToUsd` không nhiễm vào cache. Nếu
    // sau này ai điền `amountUsd` bằng chính `amountToUsd`, phải đọc lại D142(c)
    // trước khi làm — cache nhiễm null-fallback = tái tạo con bệnh lần thứ TƯ.
    const usdCache = e.amountUsd != null ? Number(e.amountUsd) : null;
    const usd = usdCache != null ? usdCache : amountToUsd(amt, e.currency, e.rateUsd ? Number(e.rateUsd) : null);
    if (usd == null) {
      expensesNonUsdByCurrency[e.currency] = (expensesNonUsdByCurrency[e.currency] ?? 0) + amt;
    } else {
      totalExpensesUsd += usd;
    }
    bump(e.currency, 'expenses', amt);
  }
  for (const t of topups) {
    const amt = Number(t.amount);
    // K3a-v2 · V-FIX-2: t.amount = lượng ĐÍCH (Quỹ Ads) trong đơn vị `currency`.
    // Chỉ cộng khi currency='USD' (paymentsTotal Google đo bằng USD).
    // USDT/USDC/EUR/GBP/… ⇒ null + đếm vào topupsNonUsdByCurrency (không suy đoán).
    // Precise VND cost accounting → `rateOfMonth` (V3), đi qua đường khác.
    const usd = amountToUsd(amt, t.currency, null);
    if (usd == null) {
      topupsNonUsdByCurrency[t.currency] = (topupsNonUsdByCurrency[t.currency] ?? 0) + amt;
    } else {
      totalTopupsUsd += usd;
    }
    bump(t.currency, 'topups', amt);
  }
  // H3 fix: non-USD commission was silently counted as $0, so real income
  // vanished from the treasury dashboard. Preload Wise X→USD rates for each
  // unique non-USD currency (cache 10min), then convert. If the Wise fetch
  // fails for a currency, that currency's entries still fall back to $0 and
  // we surface the list via `commissionRatesMissing` so the UI can warn.
  const nonUsdCurrencies = new Set(commissions.map((c) => c.currency).filter((c): c is string => Boolean(c && c !== 'USD')));
  const commissionRates = new Map<string, number>();
  const commissionRatesMissing: string[] = [];
  for (const cur of nonUsdCurrencies) {
    const r = await fetchWiseRate(cur, 'USD');
    if ('value' in r) commissionRates.set(cur, r.value);
    else commissionRatesMissing.push(cur);
  }
  for (const cm of commissions) {
    let usd = 0;
    if (cm.currency === 'USD') usd = Number(cm.grossAmount);
    else {
      const rate = commissionRates.get(cm.currency);
      if (rate) usd = Number(cm.grossAmount) * rate; // Wise convention: 1 native = `rate` USD
    }
    totalCommissionsUsd += usd;
  }

  // Roll up by month for chart.
  const monthMap = new Map<string, { contributionsUsd: number; expensesUsd: number; topupsUsd: number }>();
  const monthKey = (dateStr: string) => dateStr.slice(0, 7); // "YYYY-MM"
  for (const c of contribs) {
    const m = monthKey(c.date);
    const cur = monthMap.get(m) || { contributionsUsd: 0, expensesUsd: 0, topupsUsd: 0 };
    const usd = amountToUsd(Number(c.amount), c.currency, c.rateUsd ? Number(c.rateUsd) : null);
    if (usd != null) cur.contributionsUsd += usd;   // null ⇒ đã đếm ở loop trên (contributionsNonUsdByCurrency)
    monthMap.set(m, cur);
  }
  for (const e of expenses) {
    const m = monthKey(e.date);
    const cur = monthMap.get(m) || { contributionsUsd: 0, expensesUsd: 0, topupsUsd: 0 };
    const usdCache = e.amountUsd != null ? Number(e.amountUsd) : null;
    const usd = usdCache != null ? usdCache : amountToUsd(Number(e.amount), e.currency, e.rateUsd ? Number(e.rateUsd) : null);
    if (usd != null) cur.expensesUsd += usd;
    monthMap.set(m, cur);
  }
  for (const t of topups) {
    const m = monthKey(t.date);
    const cur = monthMap.get(m) || { contributionsUsd: 0, expensesUsd: 0, topupsUsd: 0 };
    const usd = amountToUsd(Number(t.amount), t.currency, null);
    if (usd != null) cur.topupsUsd += usd;
    monthMap.set(m, cur);
  }
  const byMonth = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v }));

  // D142 · V1 · KPI VNĐ (Tầng 0) — hàm thuần, cùng khuôn `null ⇒ đếm`.
  // Nghiệm thu ⑥: góp 22,000,001 · chi khác 100,000 · topup 5,943,000 (2 đợt) ⇒
  //   Đã góp = 22,000,001 · Số dư ròng = 15,957,001.
  const vnd = computeFundKpiVnd({
    contributions: contribs.map((c) => ({
      amount: Number(c.amount),
      currency: c.currency,
      rateUsd: c.rateUsd == null ? null : Number(c.rateUsd),
    })),
    expenses: expenses.map((e) => ({
      amount: Number(e.amount),
      currency: e.currency,
      rateUsd: e.rateUsd == null ? null : Number(e.rateUsd),
    })),
    topups: topups.map((t) => ({
      amountSource: t.amountSource == null ? null : Number(t.amountSource),
      rateVndPerUnit: t.rateVndPerUnit == null ? null : Number(t.rateVndPerUnit),
    })),
    commissions: commissions.map((cm) => ({
      grossAmount: Number(cm.grossAmount),
      currency: cm.currency,
    })),
  });

  return {
    totalContributionsUsd,
    totalExpensesUsd,
    totalTopupsUsd,
    totalCommissionsUsd,
    netBalanceUsd: totalContributionsUsd - totalExpensesUsd - totalTopupsUsd + totalCommissionsUsd,
    // D142 · V1 · VNĐ side — Tầng 0 KPI dùng cái này (không đi qua amountToUsd).
    totalContributionsVnd: vnd.totalContributionsVnd,
    totalExpensesVnd: vnd.totalExpensesVnd,
    totalTopupsVnd: vnd.totalTopupsVnd,
    totalCommissionsVnd: vnd.totalCommissionsVnd,
    netBalanceVnd: vnd.netBalanceVnd,
    byMonth,
    currencyBreakdown,
    commissionRatesMissing,
    topupsNonUsdByCurrency,   // V-FIX-2 · dòng topup không quy được về USD (cần rateOfMonth ở tầng cao hơn)
    contributionsNonUsdByCurrency,  // D142 · V2 · cùng khuôn (RULE-3)
    expensesNonUsdByCurrency,       // D142 · V2 · cùng khuôn
    contributionsNonVndByCurrency: vnd.contributionsNonVndByCurrency,   // D142 · V1
    expensesNonVndByCurrency: vnd.expensesNonVndByCurrency,             // D142 · V1
    topupsMissingVndRateCount: vnd.topupsMissingVndRateCount,           // D142 · V1
    commissionsNonVndByCurrency: vnd.commissionsNonVndByCurrency,       // D142 · V1
  };
}
