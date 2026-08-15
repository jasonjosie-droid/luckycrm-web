// K3b · V5 · Wrapper async — I/O layer cho commission-usd-context.mjs (hàm thuần · luật 8d).
// Xây `saleRateMap` một lần per query call, caller pass ctx cho rowUsd(row, ctx).
//
// Q2: buildSaleRateMap CHỈ đọc dòng `currencyId=USD` (không gộp USDT/USDC · E8 · D86).
// Q4: signature = Map<monthKey, rate> thuần, không hàm async bơm per-row.

import { prisma } from '../db';
import type { Prisma } from '@prisma/client';
import { buildSaleRateMap } from './commission-usd-context-math.mjs';
import type { CommissionUsdCtx } from './commission-usd-context-math.d.mts';

/**
 * Xây context 1 lần cho toàn bộ query. Consumer gọi 1 lần trước reducer,
 * rồi truyền `ctx` cho từng row qua `commissionRowUsdWithCtx(row, ctx)`.
 *
 * `wsWhere`: mảnh Prisma `where` scope workspace (dashboard-multi-ws lens hoặc single-ws).
 *   Ví dụ: `{ workspaceId: 5 }` · `{ workspaceId: { in: [3, 5] } }` · `{}` (system all lens).
 *   Truyền đúng thứ mà consumer đang dùng cho `commissionEntry.findMany`, đảm bảo
 *   saleRateMap suy từ CÙNG scope với dòng đang cộng (không leak rate chéo tenant).
 */
export async function getCommissionUsdContext(
  wsWhere: Prisma.CommissionEntryWhereInput = {},
): Promise<CommissionUsdCtx> {
  // 1. USD currencyId — dùng để filter dòng bán + phân biệt USD native ở rowUsd.
  const usdCur = await prisma.currency.findFirst({
    where: { code: 'USD', active: true },
    select: { id: true },
  });
  const usdCurrencyId = usdCur?.id ?? null;

  if (usdCurrencyId == null) {
    // Không có bản ghi Currency 'USD' active ⇒ toàn bộ non-USD sẽ 'no-rate'.
    // Xảy ra khi seed lệch (không được xảy ra ở prod — D89).
    return { saleRateMap: new Map(), usdCurrencyId: null };
  }

  // 2. Đọc các lần bán USD (Q2 · E8 · KHÔNG gộp USDT/USDC).
  const usdSales = await prisma.commissionEntry.findMany({
    where: {
      ...wsWhere,
      currencyId: usdCurrencyId,
      soldAt: { not: null },
      saleRateVnd: { not: null },
    },
    select: { soldAt: true, grossAmount: true, saleRateVnd: true },
  });

  // 3. Hàm thuần build map — test hành vi qua đây, không đi Prisma.
  const rows = usdSales.map((r) => ({
    soldAt: r.soldAt as Date | null,
    grossAmount: Number(r.grossAmount),
    saleRateVnd: r.saleRateVnd == null ? null : Number(r.saleRateVnd),
  }));
  const saleRateMap = buildSaleRateMap(rows);

  return { saleRateMap, usdCurrencyId };
}

/**
 * K3b V5 · Multi-workspace ctx cho consumer chạy TOÀN CỤC (rollup cron).
 * Build 1 query, group per workspace, tránh N+1 lẫn leak rate chéo tenant.
 *
 * RULE-2: rate ₫/USD suy từ dòng bán USD PHẢI theo scope workspace — nếu dùng chung
 * saleRateMap toàn cầu, EUR bán ở workspace B tháng 7 sẽ dùng rate ₫/USD của workspace A
 * (đã bán USD tháng đó), tạo con số bịa. Trả `Map<workspaceId ?? 0, ctx>` — caller nào
 * đang duyệt row có `workspaceId` thì lookup theo đó.
 *
 * Key `0` cho dòng có `workspaceId IS NULL` (data legacy pre-multi-tenant).
 */
export async function getCommissionUsdContextByWorkspace(): Promise<Map<number, CommissionUsdCtx>> {
  const usdCur = await prisma.currency.findFirst({
    where: { code: 'USD', active: true },
    select: { id: true },
  });
  const usdCurrencyId = usdCur?.id ?? null;
  const out = new Map<number, CommissionUsdCtx>();
  if (usdCurrencyId == null) return out;

  const sales = await prisma.commissionEntry.findMany({
    where: {
      currencyId: usdCurrencyId,
      soldAt: { not: null },
      saleRateVnd: { not: null },
    },
    select: { workspaceId: true, soldAt: true, grossAmount: true, saleRateVnd: true },
  });

  const byWs = new Map<number, Array<{ soldAt: Date | null; grossAmount: number; saleRateVnd: number | null }>>();
  for (const s of sales) {
    const key = s.workspaceId ?? 0;
    if (!byWs.has(key)) byWs.set(key, []);
    byWs.get(key)!.push({
      soldAt: s.soldAt as Date | null,
      grossAmount: Number(s.grossAmount),
      saleRateVnd: s.saleRateVnd == null ? null : Number(s.saleRateVnd),
    });
  }
  for (const [ws, rows] of byWs) {
    out.set(ws, { saleRateMap: buildSaleRateMap(rows), usdCurrencyId });
  }
  return out;
}

/**
 * K3b V5 · Fallback ctx cho row workspaceId không có bán USD nào — rowUsd sẽ trả 'no-rate'.
 * Giữ `usdCurrencyId` để dòng USD native vẫn quy được.
 */
export function emptyUsdCtx(usdCurrencyId: number | null): CommissionUsdCtx {
  return { saleRateMap: new Map(), usdCurrencyId };
}
