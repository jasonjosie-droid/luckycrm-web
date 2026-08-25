// K3a-v2 · V3 · Wrapper async cho rate-math.mjs — đọc Prisma, chuyển aggregate cho hàm thuần.
// Ranh giới (ACK v2 · điểm D): I/O ở đây; công thức + fallback ở rate-math.mjs (test hàng thật được).
// V-FIX-1 (D90): AccountType là chuỗi mở — nguồn ở bảng `Taxonomy` (kind='ACCOUNT_TYPE'),
// KHÔNG hằng union trong code, KHÔNG CHECK constraint DB.
// V-HF-1: đổi tên .mjs → rate-math.mjs (§0.2 số 8e) — trước là `rate.mjs` cùng tên gốc với `rate.ts`,
// webpack phân giải `./rate` → `.mjs` (không có `computeRateMatrix`) ⇒ trang Fund chết trên prod.

import { prisma } from '@/lib/db';
import { ratesByMonth, pickRateWithFallback, pickRateWithSource, type RateInputRow } from './rate-math.mjs';
import { sumAdsCostForPeriod, monthsInRangeInclusive, paymentsUsdInMonth, type AdsCostPeriodResult } from './ads-cost-period.mjs';

export type AccountType = string;   // Taxonomy-driven (TKCN·MCC·Invoice·… · D257 · DANH SÁCH MỞ D90)

/**
 * GIÁ MUA: ₫ per 1 đơn vị của (accountType, currency, workspace) trong targetMonth.
 * Cấm trung bình chéo đơn vị. Fallback tháng liền trước, lùi vô hạn (V3 · D86).
 * null ⇒ chưa có dữ liệu để suy ra (không đoán).
 *
 * @param targetMonth "YYYY-MM"
 * @param accountType Value từ Taxonomy(kind='ACCOUNT_TYPE') — VD 'TKCN' | 'MCC' | 'Invoice' | … (D257 · DANH SÁCH MỞ)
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
// K5b · V1 (17/08) · ORCHESTRATOR THIN: đọc Prisma → gọi hàm thuần `sumAdsCostForPeriod`.
// Trước K5b: hàm này TỰ tính (nhân tay `paymentsUsd * rate`). Nay: chỉ điều phối.
// Bất biến: trong repo chỉ có MỘT chỗ biết công thức Ads Cost — `ads-cost-period.mjs`.
//
// Signature ngoài GIỮ NGUYÊN để caller cũ không đổi:
// - null return fields ⇒ chưa đủ dữ liệu (không đoán).
// - Bonus × 0: nguồn `paymentsTotalUsd` là settled payments (không chứa Bonus).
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
  if (!account) return { paymentsUsd: 0, rateVndPerUnit: null, costVnd: null, accountType: null };
  const rawAt = account.accountType;

  // Validate accountType (nếu có) tồn tại + active trong Taxonomy (D90 · MỞ).
  // Nếu accountType không tồn tại trong Taxonomy ⇒ coi như CHƯA gán (unclassified)
  // để hàm thuần loại nhất quán, không viết bản thứ hai của kiểm-validate.
  let validAt: string | null = null;
  if (rawAt && rawAt !== '') {
    const taxRow = await prisma.taxonomy.findFirst({
      where: {
        kind: 'ACCOUNT_TYPE',
        value: rawAt,
        active: true,
        OR: [{ workspaceId: null }, ...(account.workspaceId != null ? [{ workspaceId: account.workspaceId }] : [])],
      },
      select: { id: true },
    });
    if (taxRow) validAt = rawAt;
  }

  // Cuối tháng target — pick snapshot mới nhất trong tháng (K10 khuôn: paymentsTotalUsd = luỹ kế).
  const monthEnd = `${monthKey}-31`;
  const snap = await prisma.billingSnapshot.findFirst({
    where: { accountId, billingDate: { lte: monthEnd, gte: `${monthKey}-01` } },
    orderBy: { capturedAt: 'desc' },
    select: { paymentsTotalUsd: true },
  });
  const paymentsUsd = snap?.paymentsTotalUsd == null ? 0 : Number(snap.paymentsTotalUsd);

  const ws = opts.workspaceId !== undefined ? opts.workspaceId : account.workspaceId;
  const currencyCode = opts.currencyCode ?? 'USD';

  // Rate + tổng đi qua HÀM THUẦN — orchestrator không tự nhân, không tự loại.
  const rate = validAt != null ? await rateOfMonth(monthKey, validAt, currencyCode, ws) : null;
  const rateGetter = (_m: string, at: string): number | null =>
    (at === validAt ? rate : null);

  const result = sumAdsCostForPeriod(
    [{ accountId, accountType: validAt, monthKey, paymentsUsd }],
    [monthKey],
    rateGetter,
  );

  return {
    paymentsUsd,
    rateVndPerUnit: rate,
    // covered=1 ⇒ hàng vào tổng ⇒ có costVnd; else null (unclassified hoặc missingRate).
    costVnd: result.coveredRowCount > 0 ? result.totalVnd : null,
    accountType: validAt,
  };
}

// ─── K5b · V1 · V3 (D125c · nhóm ②) + V4 (widget P&L Fund) ──────────────
// ORCHESTRATOR KỲ MULTI-MONTH MULTI-CID nuôi cả hai bề mặt:
//   · /expenses nhóm ② — tổng Total Pay quy VNĐ theo kỳ.
//   · /treasury/fund widget P&L — thay ô '—' Tầng 0 bằng Ads Cost thật.
// Cả hai import từ ĐÂY, cấm bản thứ hai (LUẬT MẸ · RULE-3).
//
// Đọc:
//   · GoogleAdsAccount trong workspace → map (id → accountType).
//   · BillingSnapshot per CID per THÁNG → paymentsUsd (pick snapshot mới nhất trong tháng).
//   · rateOfMonth × các (tháng × accountType) → rate cache (fallback tháng trước bên trong).
// Ghép rows { accountId, accountType, monthKey, paymentsUsd } → gọi `sumAdsCostForPeriod`.
export type AdsCostForPeriodResult = {
  period: AdsCostPeriodResult;
  months: string[];
  // Meta để bề mặt "theo dòng" (V2 · D125c nhóm ①) join tên/CID không phải query
  // lần hai. accountsById là đầy đủ scope (kể cả account không có snapshot trong kỳ).
  accountsById: Record<number, { cid: string; accountName: string | null; accountType: string | null }>;
};

export async function adsCostForPeriod(
  workspaceId: number | null,
  fromISO: string,              // "YYYY-MM-DD"
  toISO: string,                // "YYYY-MM-DD"
  opts: { currencyCode?: string } = {},
): Promise<AdsCostForPeriodResult> {
  const currencyCode = opts.currencyCode ?? 'USD';
  const months = monthsInRangeInclusive(fromISO, toISO);
  const emptyPeriod: AdsCostPeriodResult = {
    totalVnd: 0,
    totalPaymentsUsd: 0,
    byMonth: Object.fromEntries(months.map((m) => [m, { paymentsUsd: 0, vnd: 0, unclassified: 0, missingRate: 0, covered: 0 }])),
    byAccountType: {},
    unclassifiedRowCount: 0,
    missingRateRowCount: 0,
    coveredRowCount: 0,
    unclassifiedAccountIds: [],
    rowsEnriched: [],
  };
  if (months.length === 0) return { period: emptyPeriod, months, accountsById: {} };

  // Rate cache — CHỈ hỏi rateGetter cho các (month, at) THẬT xuất hiện trong rows,
  // hàm thuần không hỏi thừa. Precompute cho gọn: một pass qua rows để lấy các key
  // cần hỏi, rồi await song song.

  // Accounts + Snapshots theo phạm vi workspace.
  const wsWhere = workspaceId != null ? { workspaceId } : {};
  const accounts = await prisma.googleAdsAccount.findMany({
    where: wsWhere,
    select: { id: true, cid: true, accountName: true, accountType: true },
  });
  if (accounts.length === 0) return { period: emptyPeriod, months, accountsById: {} };
  const accountsById: Record<number, { cid: string; accountName: string | null; accountType: string | null }> = {};
  for (const a of accounts) {
    accountsById[a.id] = { cid: a.cid, accountName: a.accountName, accountType: (a.accountType && a.accountType !== '') ? a.accountType : null };
  }

  // FIX-1 · `paymentsTotalUsd` là LUỸ KẾ trọn đời (schema.prisma:582-588 +
  // period-diff.ts:16). Trước FIX: `snapshot mới nhất trong tháng` được gán
  // trực tiếp làm `paymentsUsd` ⇒ SUM chéo tháng = nhân luỹ kế lên số tháng
  // (họ ca gốc `project_campaign_daily_metric_is_snapshot`). Nay: đọc TOÀN
  // BỘ snapshots trước hết-tháng-cuối-kỳ (KHÔNG filter dưới — cần mốc trước
  // kỳ cho baseline), rồi gọi hàm thuần `paymentsUsdInMonth` cho mỗi
  // (accountId, month) — nó tự chọn hai mốc luỹ kế bằng `pickLatestBefore`
  // và trả HIỆU (clamp âm về 0). CẤM fallback sang `totalSpendAmountUsd`
  // (đối xứng K8a · §N6).
  const [lastY, lastM] = months[months.length - 1].split('-').map(Number);
  const nextMonthStart = new Date(Date.UTC(lastY, lastM, 1, 0, 0, 0));   // đầu tháng SAU tháng cuối kỳ
  const accountIds = accounts.map((a) => a.id);
  const snaps = await prisma.billingSnapshot.findMany({
    where: {
      accountId: { in: accountIds },
      capturedAt: { lt: nextMonthStart },   // toàn bộ trước hết-tháng-cuối; KHÔNG filter dưới (cần baseline)
    },
    select: { accountId: true, capturedAt: true, paymentsTotalUsd: true },
  });

  // Group snapshots per CID — hàm thuần `paymentsUsdInMonth` sẽ chọn mốc
  // đúng (latest before start + latest before end) cho từng tháng.
  const atById = new Map(accounts.map((a) => [a.id, (a.accountType && a.accountType !== '') ? a.accountType : null]));
  const snapsByCid = new Map<number, Array<{ capturedAt: Date; paymentsTotalUsd: number | null }>>();
  for (const s of snaps) {
    let arr = snapsByCid.get(s.accountId);
    if (!arr) { arr = []; snapsByCid.set(s.accountId, arr); }
    arr.push({
      capturedAt: s.capturedAt,
      paymentsTotalUsd: s.paymentsTotalUsd == null ? null : Number(s.paymentsTotalUsd),
    });
  }

  const rows: Array<{ accountId: number; accountType: string | null; monthKey: string; paymentsUsd: number }> = [];
  for (const [accId, snapList] of snapsByCid) {
    const at = atById.get(accId) ?? null;
    for (const mk of months) {
      const paymentsUsd = paymentsUsdInMonth(snapList, mk);
      if (paymentsUsd === 0) continue;    // không phát sinh trong tháng ⇒ không cần row
      rows.push({ accountId: accId, accountType: at, monthKey: mk, paymentsUsd });
    }
  }

  // Rate cache — thu tập (monthKey, accountType) cần rate.
  const rateKeys = new Set<string>();
  for (const r of rows) {
    if (r.accountType != null) rateKeys.add(`${r.monthKey}||${r.accountType}`);
  }
  const rateMap = new Map<string, number | null>();
  await Promise.all([...rateKeys].map(async (k) => {
    const [mk, at] = k.split('||');
    const rate = await rateOfMonth(mk, at, currencyCode, workspaceId);
    rateMap.set(k, rate);
  }));

  const rateGetter = (monthKey: string, accountType: string): number | null =>
    rateMap.get(`${monthKey}||${accountType}`) ?? null;

  return { period: sumAdsCostForPeriod(rows, months, rateGetter), months, accountsById };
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
