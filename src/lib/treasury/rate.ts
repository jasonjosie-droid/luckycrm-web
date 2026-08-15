// K3a-v2 · V3 · Wrapper async cho rate-math.mjs — đọc Prisma, chuyển aggregate cho hàm thuần.
// Ranh giới (ACK v2 · điểm D): I/O ở đây; công thức + fallback ở rate-math.mjs (test hàng thật được).
// V-FIX-1 (D90): AccountType là chuỗi mở — nguồn ở bảng `Taxonomy` (kind='ACCOUNT_TYPE'),
// KHÔNG hằng union trong code, KHÔNG CHECK constraint DB.
// V-HF-1: đổi tên .mjs → rate-math.mjs (§0.2 số 8e) — trước là `rate.mjs` cùng tên gốc với `rate.ts`,
// webpack phân giải `./rate` → `.mjs` (không có `computeRateMatrix`) ⇒ trang Fund chết trên prod.

import { prisma } from '@/lib/db';
import { ratesByMonth, pickRateWithFallback, pickRateWithSource, type RateInputRow } from './rate-math.mjs';

export type AccountType = string;   // Taxonomy-driven (Invoice·Ngưỡng·Thường·MCC·…) — D90

/**
 * GIÁ MUA: ₫ per 1 đơn vị của (accountType, currency, workspace) trong targetMonth.
 * Cấm trung bình chéo đơn vị. Fallback tháng liền trước, lùi vô hạn (V3 · D86).
 * null ⇒ chưa có dữ liệu để suy ra (không đoán).
 *
 * @param targetMonth "YYYY-MM"
 * @param accountType Value từ Taxonomy(kind='ACCOUNT_TYPE') — VD 'Invoice' | 'Ngưỡng' | 'Thường' | 'MCC' | …
 * @param currencyCode 'USD' | 'USDT' | 'EUR' | ... (code của Currency)
 * @param workspaceId  null = xuyên workspace (SYSTEM view)
 */
export async function rateOfMonth(
  targetMonth: string,
  accountType: AccountType,
  currencyCode: string,
  workspaceId: number | null,
): Promise<number | null> {
  const currency = await prisma.currency.findUnique({ where: { code: currencyCode } });
  if (!currency) return null;

  // Lấy topups tới cuối tháng target — bao phủ cả tháng target và tháng liền trước cho fallback.
  const rows = await prisma.campaignTopup.findMany({
    where: {
      accountType,
      currencyId: currency.id,
      ...(workspaceId != null ? { workspaceId } : {}),
      amountSource: { not: null },
      rateVndPerUnit: { not: null },
      // date là string "YYYY-MM-DD"; so sánh chuỗi = so sánh lịch nhờ zero-padding.
      date: { lte: `${targetMonth}-31` },
    },
    select: { date: true, amount: true, amountSource: true, rateVndPerUnit: true },
  });

  const pureRows: RateInputRow[] = rows.map((r) => ({
    monthKey: r.date.slice(0, 7),
    ttVnd:
      r.amountSource != null && r.rateVndPerUnit != null
        ? Number(r.amountSource) * Number(r.rateVndPerUnit)
        : null,
    dest: Number(r.amount),
  }));

  return pickRateWithFallback(ratesByMonth(pureRows), targetMonth);
}

// ─── V4 · Ads Cost VNĐ (SHEET §2) ──────────────────────────────────────
// Ads Cost VNĐ per CID/tháng = Tiền Pay × rateOfMonth(tháng, accountType, đơn vị)
// 🟥 Tiền Bonus × 0 — không bao giờ nhân tỷ giá (D31b + D86 · SHEET §2 dòng 63).
// Nguồn Tiền Pay = BillingSnapshot.paymentsTotalUsd (K10 · D83 · settled payments).
// Đơn vị nạp thực (USDT/USD/…) là INPUT của caller — không suy đoán từ tên mã (V-FIX-2 · E8).
//
// Trả null nếu chưa đủ dữ liệu để suy ra (không đoán).
export async function adsCostVnd(
  accountId: number,
  monthKey: string,             // "YYYY-MM"
  opts: { currencyCode?: string; workspaceId?: number | null } = {},
): Promise<{
  paymentsUsd: number;          // Tiền Pay (settled, USD)
  rateVndPerUnit: number | null;
  costVnd: number | null;
  accountType: string | null;
}> {
  const account = await prisma.googleAdsAccount.findUnique({
    where: { id: accountId },
    select: { accountType: true, workspaceId: true },
  });
  if (!account?.accountType) return { paymentsUsd: 0, rateVndPerUnit: null, costVnd: null, accountType: null };
  const at = account.accountType as string;
  // Validate accountType tồn tại trong Taxonomy · active — không giả định danh sách nào (D90).
  const taxRow = await prisma.taxonomy.findFirst({
    where: {
      kind: 'ACCOUNT_TYPE',
      value: at,
      active: true,
      OR: [{ workspaceId: null }, ...(account.workspaceId != null ? [{ workspaceId: account.workspaceId }] : [])],
    },
    select: { id: true },
  });
  if (!taxRow) return { paymentsUsd: 0, rateVndPerUnit: null, costVnd: null, accountType: null };

  // Cuối tháng target — pick snapshot mới nhất trong tháng (K10 khuôn: paymentsTotalUsd = luỹ kế).
  const monthEnd = `${monthKey}-31`;
  const snap = await prisma.billingSnapshot.findFirst({
    where: { accountId, billingDate: { lte: monthEnd, gte: `${monthKey}-01` } },
    orderBy: { capturedAt: 'desc' },
    select: { paymentsTotalUsd: true },
  });
  const paymentsUsd = snap?.paymentsTotalUsd == null ? 0 : Number(snap.paymentsTotalUsd);

  const ws = opts.workspaceId !== undefined ? opts.workspaceId : account.workspaceId;
  const rate = await rateOfMonth(monthKey, at, opts.currencyCode ?? 'USD', ws);

  return {
    paymentsUsd,
    rateVndPerUnit: rate,
    costVnd: rate != null ? paymentsUsd * rate : null,
    accountType: at,
  };
}

// Rate matrix cho UI Fund: N tháng gần nhất × (mỗi accountType từ Taxonomy) × mỗi mã Currency.
// Trống ⇒ rate = null (fallback tháng trước đã được ứng dụng bên trong).
// V-F2-2: `sourceMonth` phân biệt rate của CHÍNH tháng vs FALLBACK từ tháng trước —
// UI phải hiện nhãn để người đọc biết số nào là thật, số nào kéo lại (ngữ nghĩa · D30a).
export type RateMatrixRow = {
  monthKey: string;
  accountType: string;
  currencyCode: string;
  rate: number | null;
  sourceMonth: string | null;   // === monthKey ⇒ own; < monthKey ⇒ fallback; null ⇒ chưa có dữ liệu
};

// V-HF-4: gộp truy vấn — trước là 3 vòng lồng nhau `M × A × C × 2 query` (~240 lượt/mở Fund).
// Sau: **3 truy vấn** song song lấy toàn cửa sổ tháng, gom theo (accountType, currencyId)
// trong RAM, dùng lại `ratesByMonth` + `pickRateWithFallback` (hàm thuần vốn nhận cả mảng).
// KHÔNG await trong vòng lặp, KHÔNG viết hàm gộp mới.
export async function computeRateMatrix(
  workspaceId: number | null,
  monthsBack: number = 6,
): Promise<RateMatrixRow[]> {
  const today = new Date();
  const months: string[] = [];
  for (let i = 0; i < monthsBack; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    months.push(`${yyyy}-${mm}`);
  }
  const latestMonth = months[0]; // "YYYY-MM" mới nhất; date filter đến cuối tháng đó, bao phủ fallback lùi vô hạn.

  const [currencies, accountTypeRows, topups] = await Promise.all([
    prisma.currency.findMany({
      where: { active: true, code: { not: 'VND' } }, // đơn vị dùng cho nạp ads; VND không mua ads
      select: { id: true, code: true },
      orderBy: { order: 'asc' },
    }),
    // V-FIX-1: accountTypes từ Taxonomy — không hằng (D90).
    prisma.taxonomy.findMany({
      where: {
        kind: 'ACCOUNT_TYPE',
        active: true,
        OR: [{ workspaceId: null }, ...(workspaceId != null ? [{ workspaceId }] : [])],
      },
      select: { value: true },
      orderBy: { order: 'asc' },
    }),
    prisma.campaignTopup.findMany({
      where: {
        ...(workspaceId != null ? { workspaceId } : {}),
        amountSource: { not: null },
        rateVndPerUnit: { not: null },
        currencyId: { not: null },
        // Cuối tháng mới nhất — bao phủ mọi tháng target + fallback lùi vô hạn.
        date: { lte: `${latestMonth}-31` },
      },
      select: { accountType: true, currencyId: true, date: true, amount: true, amountSource: true, rateVndPerUnit: true },
    }),
  ]);

  // Gom theo scope (accountType, currencyId) trong RAM — mỗi scope một mảng RateInputRow thuần.
  const scopeKey = (at: string, cId: number) => `${at}||${cId}`;
  const scopeRows = new Map<string, RateInputRow[]>();
  for (const t of topups) {
    if (t.currencyId == null || t.amountSource == null || t.rateVndPerUnit == null) continue;
    const key = scopeKey(t.accountType, t.currencyId);
    let arr = scopeRows.get(key);
    if (!arr) { arr = []; scopeRows.set(key, arr); }
    arr.push({
      monthKey: t.date.slice(0, 7),
      ttVnd: Number(t.amountSource) * Number(t.rateVndPerUnit),
      dest: Number(t.amount),
    });
  }
  // Suy ra Map<monthKey, rate> cho từng scope một lần — dùng hàm thuần `ratesByMonth`.
  const scopeMonthRates = new Map<string, Map<string, number>>();
  for (const [key, rows] of scopeRows) {
    scopeMonthRates.set(key, ratesByMonth(rows));
  }

  const out: RateMatrixRow[] = [];
  for (const m of months) {
    for (const at of accountTypeRows) {
      for (const c of currencies) {
        const map = scopeMonthRates.get(scopeKey(at.value, c.id));
        const { rate, sourceMonth } = map
          ? pickRateWithSource(map, m)
          : { rate: null, sourceMonth: null };
        out.push({ monthKey: m, accountType: at.value, currencyCode: c.code, rate, sourceMonth });
      }
    }
  }
  return out;
}
