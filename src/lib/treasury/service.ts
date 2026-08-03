// P6 Treasury — Business logic layer (service.ts).
// Aggregation + reconciliation across FundContribution / Expense / CampaignTopup / CommissionEntry.

import { prisma } from '@/lib/db';
import { fetchWiseRate } from '@/lib/util/wise-currency';
import type { CashFlowSummary } from './types';

function amountToUsd(amount: number, currency: string, rateUsd: number | null): number {
  if (currency === 'USD') return amount;
  if (!rateUsd || rateUsd === 0) return 0;   // graceful fallback — 0 signals missing rate for downstream tally
  return amount / rateUsd;
}

// Cash-flow summary xuyên toàn workspace hoặc theo range date.
// Returns aggregates in USD (base normalize) + breakdown per currency for audit.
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
      select: { date: true, amount: true, currency: true, amountUsd: true, rateUsd: true },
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

  for (const c of contribs) {
    const usd = amountToUsd(Number(c.amount), c.currency, c.rateUsd ? Number(c.rateUsd) : null);
    totalContributionsUsd += usd;
    bump(c.currency, 'contributions', Number(c.amount));
  }
  for (const e of expenses) {
    const usd = e.amountUsd != null ? Number(e.amountUsd) : amountToUsd(Number(e.amount), e.currency, e.rateUsd ? Number(e.rateUsd) : null);
    totalExpensesUsd += usd;
    bump(e.currency, 'expenses', Number(e.amount));
  }
  for (const t of topups) {
    const usd = t.amountUsd != null ? Number(t.amountUsd) : amountToUsd(Number(t.amount), t.currency, t.rateUsd ? Number(t.rateUsd) : null);
    totalTopupsUsd += usd;
    bump(t.currency, 'topups', Number(t.amount));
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
    cur.contributionsUsd += amountToUsd(Number(c.amount), c.currency, c.rateUsd ? Number(c.rateUsd) : null);
    monthMap.set(m, cur);
  }
  for (const e of expenses) {
    const m = monthKey(e.date);
    const cur = monthMap.get(m) || { contributionsUsd: 0, expensesUsd: 0, topupsUsd: 0 };
    cur.expensesUsd += e.amountUsd != null ? Number(e.amountUsd) : amountToUsd(Number(e.amount), e.currency, e.rateUsd ? Number(e.rateUsd) : null);
    monthMap.set(m, cur);
  }
  for (const t of topups) {
    const m = monthKey(t.date);
    const cur = monthMap.get(m) || { contributionsUsd: 0, expensesUsd: 0, topupsUsd: 0 };
    cur.topupsUsd += t.amountUsd != null ? Number(t.amountUsd) : amountToUsd(Number(t.amount), t.currency, t.rateUsd ? Number(t.rateUsd) : null);
    monthMap.set(m, cur);
  }
  const byMonth = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v }));

  return {
    totalContributionsUsd,
    totalExpensesUsd,
    totalTopupsUsd,
    totalCommissionsUsd,
    netBalanceUsd: totalContributionsUsd - totalExpensesUsd - totalTopupsUsd + totalCommissionsUsd,
    byMonth,
    currencyBreakdown,
    commissionRatesMissing,
  };
}
