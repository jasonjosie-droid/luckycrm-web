// K3b · V5 · Cột USD — MASTER duyệt 5/5 (§K3b-V5).
// Hàm THUẦN, cho phép test hành vi trên hàng thật (luật §0.2 số 8d).
// I/O do wrapper async trong ./commission-usd-context.ts đảm nhiệm — file này KHÔNG import Prisma.
//
// TIÊU DÙNG K3a (D87 · cấm khai lại): IMPORT `ratesByMonth` từ treasury/rate-math.mjs (K3a chủ).
// Đối xứng khuôn K3a rate.mjs: rows = { monthKey, ttVnd, dest }.
//
// Q1 KÈM (§K3b-V5): fallback vô hạn — nhưng số suy từ rate tháng KHÁC phải PHÂN BIỆT được
// với số suy từ rate của chính tháng đó. Trả `{ rate, from, isFallback }`, người đọc thấy `from` khác
// `targetMonth` là biết đây là số kéo lại (đội lốt = bịa · §K3a-v2-FIX-2 V-F2-2 cùng luật cho rate mua).
//
// Q2: `₫/USD` của tháng CHỈ suy từ dòng `currencyId=USD` (không gộp USDT/USDC · E8 · D86).
//
// E9 (rowUsd): dòng đã bán ⇒ VNĐ của dòng = amount × saleRateVnd (CỦA CHÍNH nó, không trung bình).
//              rồi mới quy USD qua rate tháng (cùng hệ "giá bán" · D30a · không mượn hệ giá mua).

import { ratesByMonth } from '../treasury/rate-math.mjs';

/**
 * Lấy monthKey "YYYY-MM" từ Date/string soldAt.
 * @param {Date | string | null | undefined} soldAt
 * @returns {string | null}
 */
export function monthKeyOfSold(soldAt) {
  if (soldAt == null) return null;
  const d = soldAt instanceof Date ? soldAt : new Date(soldAt);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Q2 · Suy `₫/USD` per tháng CHỈ từ các lần bán USD (currencyId=USD, soldAt!=null, saleRateVnd!=null).
 * Không gộp USDT/USDC — E8: không neo 1:1.
 *
 * @param {ReadonlyArray<{ soldAt: Date | string | null; grossAmount: number; saleRateVnd: number | null }>} usdSaleRows
 * @returns {Map<string, number>} monthKey → ₫/USD (Σ VNĐ ÷ Σ USD trong tháng đó)
 */
export function buildSaleRateMap(usdSaleRows) {
  const rows = [];
  for (const r of usdSaleRows) {
    if (r == null) continue;
    if (r.saleRateVnd == null) continue;
    const monthKey = monthKeyOfSold(r.soldAt);
    if (monthKey == null) continue;
    const dest = Number(r.grossAmount);
    const rate = Number(r.saleRateVnd);
    if (!Number.isFinite(dest) || !Number.isFinite(rate)) continue;
    rows.push({ monthKey, ttVnd: dest * rate, dest });
  }
  return ratesByMonth(rows);
}

/**
 * Q1 KÈM · Fallback vô hạn CÓ đánh dấu nguồn.
 * `from` khác `targetMonth` ⇒ `isFallback=true` — người đọc nhìn được số này KÉO từ tháng nào.
 *
 * @param {Map<string, number>} saleRateMap
 * @param {string} targetMonth "YYYY-MM"
 * @returns {{ rate: number; from: string; isFallback: boolean } | null}
 */
export function pickSaleRateWithSource(saleRateMap, targetMonth) {
  const own = saleRateMap.get(targetMonth);
  if (own != null) return { rate: own, from: targetMonth, isFallback: false };
  const priorMonths = [];
  for (const m of saleRateMap.keys()) {
    if (m < targetMonth) priorMonths.push(m);
  }
  priorMonths.sort();
  for (let i = priorMonths.length - 1; i >= 0; i--) {
    const r = saleRateMap.get(priorMonths[i]);
    if (r != null) return { rate: r, from: priorMonths[i], isFallback: true };
  }
  return null;
}

/**
 * Q1 · Nhân dạng lý do trả USD/null — cho counter và caller phân biệt.
 * @typedef {'usd-native' | 'sold-own-month' | 'sold-fallback' | 'unsold-non-usd' | 'no-rate'} RowUsdReason
 */

/**
 * Ctx chứa `saleRateMap` (đã build ở wrapper async) + `usdCurrencyId` (id USD trong Currency).
 * @typedef {{ saleRateMap: Map<string, number>; usdCurrencyId: number | null }} CommissionUsdCtx
 */

/**
 * E9 · Quy 1 dòng CommissionEntry ra USD, dùng saleRateMap của workspace.
 *
 * Cây quyết định:
 *   1) currencyId === usdCurrencyId (USD native) ⇒ USD = amount, bất kể sold or not.
 *   2) currencyId khác (non-USD) chưa bán (soldAt null / saleRateVnd null) ⇒ null · 'unsold-non-usd'.
 *   3) non-USD đã bán:
 *        vndOfRow = amount × saleRateVnd (E9 tỷ giá của DÒNG, KHÔNG trung bình)
 *        pickSaleRateWithSource(saleRateMap, monthKey(soldAt))
 *        có ⇒ USD = vndOfRow / rate ; reason = own-month | fallback (kèm fallbackMonth)
 *        không ⇒ null · 'no-rate' (đếm — Q2: không có bán USD tháng đó = không có quan sát ₫/USD)
 *
 * @param {{ currencyId: number | null; grossAmount: number; saleRateVnd: number | null; soldAt: Date | string | null }} row
 * @param {CommissionUsdCtx} ctx
 * @returns {{ usd: number | null; reason: RowUsdReason; fallbackMonth?: string }}
 */
export function rowUsd(row, ctx) {
  const amount = Number(row.grossAmount);
  if (!Number.isFinite(amount)) return { usd: null, reason: 'no-rate' };

  // (1) USD native — luôn quy được, không cần rate map.
  if (ctx.usdCurrencyId != null && row.currencyId === ctx.usdCurrencyId) {
    return { usd: amount, reason: 'usd-native' };
  }

  // (2) non-USD chưa bán — float của chuỗi ký quỹ (D84 H1 · CẤM quy VNĐ · CẤM bịa USD).
  if (row.soldAt == null || row.saleRateVnd == null) {
    return { usd: null, reason: 'unsold-non-usd' };
  }

  // (3) non-USD đã bán — VNĐ của dòng qua tỷ giá dòng, rồi USD qua rate tháng cùng hệ "giá bán".
  const saleRate = Number(row.saleRateVnd);
  if (!Number.isFinite(saleRate)) return { usd: null, reason: 'unsold-non-usd' };
  const vndOfRow = amount * saleRate;
  const monthKey = monthKeyOfSold(row.soldAt);
  if (monthKey == null) return { usd: null, reason: 'no-rate' };
  const picked = pickSaleRateWithSource(ctx.saleRateMap, monthKey);
  if (picked == null) return { usd: null, reason: 'no-rate' };
  const usd = vndOfRow / picked.rate;
  if (picked.isFallback) {
    return { usd, reason: 'sold-fallback', fallbackMonth: picked.from };
  }
  return { usd, reason: 'sold-own-month' };
}
