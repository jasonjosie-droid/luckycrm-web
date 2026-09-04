// K9a · ĐỐI SOÁT KÝ QUỸ · trang server (D32 · D40 · §K.2 findings)
//
// Bối cảnh: nhịp 1 của D32 — chạy phương trình đóng 8 số hạng bằng SỔ NHẬP TAY
// (CustodyBalanceSnapshot · M9), ra ngay `(h) THẤT THOÁT`. K9b sẽ thay chỗ nhập
// tay bằng `TreasuryAccount` + `TreasuryTransfer` — bảng này vẫn đứng để đối
// chứng 2 nhịp (findings §K.4 "acceptance test cho nhịp 2").
//
// D28-REV · D118: gate LEADER+ (đọc sổ quỹ) — dùng lại `requireTreasuryRead` ·
// khai một chỗ ở rbac-gate.ts. Cửa GHI custody FOUNDER+ (D40 · requireCustodyWrite).
//
// RULE-2 · per-workspace: `(h)` của nhóm A KHÔNG bù trừ nhóm B (findings M4).
// SYSTEM view=all (ws=undefined) ⇒ empty state + hướng chọn workspace, KHÔNG
// gộp chéo (đó là bịa số như M2b findings đã cấm cho D30a).
//
// DÙNG LẠI 5 helper (RULE-3 · LUẬT MẸ · prompt §K9a ③):
//   · `adsCostForPeriod` (rate.ts:152) → (e) `paymentsTotal_UsdxRateOfMonth` VNĐ
//   · `pickLatestBefore` (analytics/pick-prev.mjs) → (d) balance GAds cuối kỳ
//   · `rateOfMonth` (rate.ts:24) → quy USD → VNĐ per accountType cho (d)
//   · `ratesByMonth`+`pickRateWithFallback` (rate-math.mjs) → workspace-wide
//     rate per currency cho quy custody snapshots (a)(b)(c) non-VND
//   · `topupSourceToVnd` (fund-kpi-vnd.mjs) → outflow VNĐ
// Guard V6(d) neo IMPORT các hàm này thật sự có mặt (E20 · 0 delta không chứng
// minh có dùng — phải assert có gọi).

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, type Role } from '@/lib/auth';
import { evaluateWsRole, canWriteCustody as canWriteCustodyFn } from '@/lib/rbac-gate';
import { recordRoleEscalation } from '@/lib/access-alert';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import {
  adsCostForPeriod,
  rateOfMonth,
  topupSourceToVnd,
  computeReconciliation,
  sumCustodyByKind,
  sumFeeVnd,
  pickLatestPerCustody,
} from '@/lib/treasury';
import { ratesByMonth, pickRateWithFallback } from '@/lib/treasury/rate-math.mjs';
import { pickLatestBefore } from '@/lib/analytics/pick-prev.mjs';
import { computeFxDiff } from '@/lib/treasury/compute-fx-diff.mjs';
import ReconciliationWorkspace from './ReconciliationWorkspace';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LEADER_MIN: Role = 'LEADER';

// K5b khuôn · 12 tháng gần nhất mặc định (dùng lại DateRangePicker /expenses).
function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const toY = now.getUTCFullYear();
  const toM = String(now.getUTCMonth() + 1).padStart(2, '0');
  const toD = String(now.getUTCDate()).padStart(2, '0');
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const fromY = start.getUTCFullYear();
  const fromM = String(start.getUTCMonth() + 1).padStart(2, '0');
  return { from: `${fromY}-${fromM}-01`, to: `${toY}-${toM}-${toD}` };
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function normDate(raw: string | string[] | undefined): string | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (!s || !DATE_RE.test(s)) return null;
  return s;
}

// Kỳ vọng 3 loại nơi giữ cho phương trình (a)(b)(c). D41 · D90: danh sách MỞ —
// UI cho phép nhập thêm loại tự do (custodyKind text), nhưng 3 loại này BẮT
// BUỘC hiện dòng trong thác nước (kể cả chưa có snapshot ⇒ 0 · E17 mặt dương).
const KIND_USDT = 'USDT_WALLET';
const KIND_AGENCY = 'AGENCY';
const KIND_VCC = 'VCC_PROVIDER';

export default async function ReconciliationPage(
  { searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> },
) {
  const session = await requireSession();
  const { allowed, wsRole } = await evaluateWsRole(session, LEADER_MIN);

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/treasury/reconciliation',
      requiredRole: LEADER_MIN,
      actualRole: wsRole ?? session.role ?? 'STAFF',
    }).catch(() => {});
    return (
      <div className="max-w-2xl mx-auto py-sp-10 px-sp-2">
        <div className="rounded-box border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Đối soát ký quỹ chỉ dành cho LEADER trở lên. Cửa NHẬP số dư = FOUNDER+.
          </p>
          <div className="mt-6">
            <Link href="/dashboard" className="inline-flex items-center min-h-[44px] px-5 rounded-md border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg">
              ← Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // K6-α-FIX-1 (D169) · UI toggle dùng building block canWriteCustody (đọc CHÍNH
  // CUSTODY_WRITE_MIN nội bộ rbac-gate.ts · D40). Page KHÔNG biết bậc — K6-β đổi
  // nguồn Permission table = sửa thân helper, page 0 dòng. Alias `canWriteCustodyFn`
  // để tránh đụng biến local `canWriteCustody` (giữ tên prop cho ReconciliationWorkspace).
  const canWriteCustody = await canWriteCustodyFn(session);
  const ws = await scopeWorkspaceId(session);
  const writeWsId = await writeWorkspaceId(session);

  // RULE-2 · SYSTEM view=all (ws === undefined) ⇒ empty state, KHÔNG gộp chéo.
  // Prompt §K9a V2 "Chạy PER WORKSPACE · (h) của nhóm A không bù trừ nhóm B".
  if (ws === undefined && session.isSystem) {
    return (
      <div className="max-w-3xl mx-auto py-sp-10 px-sp-2">
        <h1 className="text-2xl font-strong text-primary mb-3">Đối soát ký quỹ</h1>
        <div className="rounded-box border border-decorative bg-surface-panel p-6">
          <p className="text-secondary">
            Phương trình đóng 8 số hạng (D32 · §K.2) chạy <b>per workspace</b>. Ở chế độ
            SYSTEM view=all số của một nhóm sẽ bù trừ nhóm khác — vi phạm RULE-2.
            Chọn một workspace ở nút chọn workspace (góc trên bên phải) để mở đối soát của nhóm đó.
          </p>
        </div>
      </div>
    );
  }
  if (ws === -1) {
    // scopeWorkspaceId fail-safe → không thấy dữ liệu, tránh render bảng rỗng gây hiểu nhầm.
    return (
      <div className="max-w-3xl mx-auto py-sp-10 px-sp-2">
        <h1 className="text-2xl font-strong text-primary mb-3">Đối soát ký quỹ</h1>
        <div className="rounded-box border border-status-bad-line bg-status-bad-bg p-6 text-data-neg">
          Không xác định được workspace hiện tại. Đăng xuất và đăng nhập lại, hoặc liên hệ Owner.
        </div>
      </div>
    );
  }

  const sp = (await searchParams) ?? {};
  const def = defaultRange();
  const from = normDate(sp.from) ?? def.from;
  const to = normDate(sp.to) ?? def.to;
  const toMonth = to.slice(0, 7);

  // ─── (e) Total Pay VNĐ theo kỳ · dùng lại orchestrator K5b (RULE-3) ────
  const adsCost = await adsCostForPeriod(ws ?? null, from, to);

  // ─── Đợt nạp trong kỳ · outflowVnd (Σ topupSourceToVnd) + (f) sumFeeVnd ─
  const topupsInPeriod = await prisma.campaignTopup.findMany({
    where: {
      ...(ws !== undefined ? { workspaceId: ws } : {}),
      date: { gte: from, lte: to },
    },
    include: { currencyRef: { select: { id: true, code: true, decimals: true } } },
    orderBy: { date: 'desc' },
  });
  let outflowVnd = 0;
  let outflowSkippedCount = 0;
  for (const t of topupsInPeriod) {
    const v = topupSourceToVnd(
      t.amountSource == null ? null : Number(t.amountSource),
      t.rateVndPerUnit == null ? null : Number(t.rateVndPerUnit),
    );
    if (v == null) outflowSkippedCount += 1;
    else outflowVnd += v;
  }
  const feeAgg = sumFeeVnd(
    topupsInPeriod.map((t) => ({
      amount: t.amount.toString(),
      amountSource: t.amountSource == null ? null : t.amountSource.toString(),
      rateVndPerUnit: t.rateVndPerUnit == null ? null : t.rateVndPerUnit.toString(),
    })),
  );

  // ─── (a)(b)(c) Custody snapshots ≤ toMonth · pick latest per (kind × name × currency) ─
  const custodyRaw = await prisma.custodyBalanceSnapshot.findMany({
    where: {
      ...(ws !== undefined ? { workspaceId: ws } : {}),
      periodKey: { lte: toMonth },
    },
    include: { currency: { select: { id: true, code: true, decimals: true } } },
    orderBy: [{ periodKey: 'desc' }],
  });
  const custodyLatest = pickLatestPerCustody(
    custodyRaw.map((s) => ({
      custodyKind: s.custodyKind,
      custodyName: s.custodyName,
      currencyId: s.currencyId,
      currencyCode: s.currency.code,
      amount: s.amount.toString(),
      periodKey: s.periodKey,
    })),
    toMonth,
  );

  // Workspace-wide rate per non-VND currency ≤ toMonth (D30a giá vốn · CẤM
  // Wise-frozen · D142c CẤM `?? 0`). Custody balance ở đơn vị non-VND (USDT ·
  // USD · EUR · GBP) → quy VNĐ bằng giá đã mua trong workspace này.
  //
  // FIX-1 (D30a · lệnh MASTER 18/08): thêm 'USD' vào tập LUÔN compute — dùng
  // cho ngưỡng cảnh báo (h) trong workspace client. CẤM hằng số tỷ giá (giá vốn
  // tháng 8 thật là 28.254/28.350 — hằng 25.000 lệch 12% ⇒ (h) kêu sớm 12%).
  // Không có rate ⇒ null ⇒ UI skip ngưỡng + nhãn "chưa đủ dữ liệu để so ngưỡng".
  const nonVndCodes = new Set<string>(['USD']);
  for (const p of custodyLatest) if (p.currencyCode !== 'VND') nonVndCodes.add(p.currencyCode);
  const currencyRateMap = new Map<string, number | null>();
  for (const code of nonVndCodes) {
    // ratesByMonth + pickRateWithFallback (rate-math.mjs · RULE-3) — không viết
    // hàm aggregate mới. Truy vấn topups toàn workspace + currency, KHÔNG lọc
    // accountType (custody balance không thuộc accountType nào; float bằng
    // giá vốn TRUNG BÌNH đã mua).
    const rows = await prisma.campaignTopup.findMany({
      where: {
        ...(ws !== undefined ? { workspaceId: ws } : {}),
        currency: code,
        amountSource: { not: null },
        rateVndPerUnit: { not: null },
        date: { lte: `${toMonth}-31` },
      },
      select: { date: true, amount: true, amountSource: true, rateVndPerUnit: true },
    });
    const pure = rows.map((r) => ({
      monthKey: r.date.slice(0, 7),
      ttVnd:
        r.amountSource != null && r.rateVndPerUnit != null
          ? Number(r.amountSource) * Number(r.rateVndPerUnit)
          : null,
      dest: Number(r.amount),
    }));
    currencyRateMap.set(code, pickRateWithFallback(ratesByMonth(pure), toMonth));
  }
  const quoteToVnd = (amount: number, code: string): number | null => {
    if (code === 'VND') return amount;
    const r = currencyRateMap.get(code);
    if (r == null || !Number.isFinite(r)) return null;
    return amount * r;
  };

  const { byKind, totalByKindVnd } = sumCustodyByKind(
    custodyLatest.map((p) => ({ custodyKind: p.custodyKind, amount: p.amount, currencyCode: p.currencyCode })),
    quoteToVnd,
  );
  // [HARD] Ranh giới null/0 (E17 · D127b):
  //   · Kind CHƯA có dòng nào (chưa nhập) ⇒ 0 · valid (chưa có tồn ở nơi đó).
  //   · Kind có dòng NHƯNG tất cả không quy được ⇒ null · missing rate.
  const pickKindVnd = (kind: string): number | null => {
    if (!(kind in byKind)) return 0;
    return totalByKindVnd[kind];
  };
  const aUsdtWalletVnd = pickKindVnd(KIND_USDT);
  const bAgencyVnd = pickKindVnd(KIND_AGENCY);
  const cVccProviderVnd = pickKindVnd(KIND_VCC);

  // ─── (d) balanceAmount GAds cuối kỳ per CID quy VNĐ ──────────────────
  // Dùng lại `pickLatestBefore` (analytics/pick-prev.mjs · RULE-3) + `rateOfMonth`
  // (rate.ts · giá vốn per accountType). CẤM fallback Wise-frozen (D30a).
  const accounts = await prisma.googleAdsAccount.findMany({
    where: ws != null ? { workspaceId: ws } : {},
    select: { id: true, accountType: true },
  });
  const atById = new Map<number, string | null>(
    accounts.map((a) => [a.id, a.accountType && a.accountType !== '' ? a.accountType : null]),
  );
  const [lastY, lastM] = toMonth.split('-').map(Number);
  const nextMonthStart = new Date(Date.UTC(lastY, lastM, 1, 0, 0, 0));
  const accountIds = accounts.map((a) => a.id);
  const balSnaps = accountIds.length === 0
    ? []
    : await prisma.billingSnapshot.findMany({
        where: { accountId: { in: accountIds }, capturedAt: { lt: nextMonthStart } },
        select: { accountId: true, capturedAt: true, balanceAmountUsd: true },
      });
  const balByCid = new Map<number, Array<{ capturedAt: Date; balanceAmountUsd: number | null }>>();
  for (const s of balSnaps) {
    let arr = balByCid.get(s.accountId);
    if (!arr) { arr = []; balByCid.set(s.accountId, arr); }
    arr.push({
      capturedAt: s.capturedAt,
      balanceAmountUsd: s.balanceAmountUsd == null ? null : Number(s.balanceAmountUsd),
    });
  }
  // Cache rate USD per accountType lastMonth (batch — CẤM N+1).
  const atSeen = new Set<string>();
  for (const at of atById.values()) if (at != null) atSeen.add(at);
  const rateUsdByAt = new Map<string, number | null>();
  await Promise.all(
    [...atSeen].map(async (at) => {
      const r = await rateOfMonth(toMonth, at, 'USD', ws ?? null);
      rateUsdByAt.set(at, r);
    }),
  );
  let dVndAcc = 0;
  let dCoveredCount = 0;
  let dMissingRateCount = 0;
  let dUnclassifiedCount = 0;
  const dUnclassifiedAccountIds = new Set<number>();
  for (const [accId, snaps] of balByCid) {
    const balUsd = pickLatestBefore(snaps, nextMonthStart, (s) => s.balanceAmountUsd);
    if (balUsd == null || !Number.isFinite(balUsd)) continue;   // account chưa từng sync balance ⇒ 0 tồn (không tính, không đếm)
    const at = atById.get(accId) ?? null;
    if (at == null) { dUnclassifiedCount += 1; dUnclassifiedAccountIds.add(accId); continue; }
    const r = rateUsdByAt.get(at);
    if (r == null || !Number.isFinite(r)) { dMissingRateCount += 1; continue; }
    dVndAcc += balUsd * r;
    dCoveredCount += 1;
  }
  // E17 mặt dương · 0 accounts ⇒ 0 (chưa có tài khoản = 0 balance). Có accounts
  // mà TOÀN BỘ missing (không có covered) ⇒ null (D127b). Có phần covered ⇒
  // hiện số phần covered (khuôn K5b `adsCost.period.totalVnd` cũng vậy — báo
  // đếm cảnh báo ở nhãn UI).
  const dGadsBalanceVnd: number | null =
    accounts.length === 0
      ? 0
      : dCoveredCount === 0 && (dMissingRateCount > 0 || dUnclassifiedCount > 0)
        ? null
        : dVndAcc;

  // (e) Total Pay VNĐ · số PHẦN đã cover; nếu 0 phát sinh cũng là 0.
  const eTotalPayVnd: number | null = adsCost.period.totalVnd;

  // (f) phí — sốPHẦN đã đo. Không tất cả topup có amountSource+rate (D42 nhận
  // cả 2 dạng) ⇒ feeVnd chỉ tính phần biết. Nếu 0 topup nào có đủ 2 vế ⇒ null
  // (không phải "0 phí" — là "chưa đo được phí nào").
  const fFeeVnd: number | null =
    topupsInPeriod.length === 0
      ? 0
      : feeAgg.countedCount === 0
        ? null
        : feeAgg.feeVnd;

  // (g) Lệch tỉ giá đã thực hiện — K9b wire qua TreasuryTransfer chain lịch sử
  // rate per hop. `computeFxDiff` trả null nếu ANY hop thiếu rate (lịch sử
  // HOẶC rateNow) ⇒ (h) hấp thụ (g) như K9a. rateNowPerUnit dùng lại
  // `currencyRateMap` (giá vốn workspace kỳ cuối · D30a · CẤM Wise-frozen).
  const transfersInPeriod = await prisma.treasuryTransfer.findMany({
    where: {
      ...(ws !== undefined ? { workspaceId: ws } : {}),
      date: {
        gte: new Date(`${from}T00:00:00Z`),
        lte: new Date(`${to}T23:59:59.999Z`),
      },
    },
    select: {
      amountOut: true,
      currencyOut: true,
      amountIn: true,
      currencyIn: true,
      rate: true,
    },
    orderBy: { date: 'asc' },
  });
  const rateNowPerUnit = (code: string): number | null => {
    if (code === 'VND') return 1;
    const r = currencyRateMap.get(code);
    return r == null || !Number.isFinite(r) ? null : r;
  };
  const fxDiff = computeFxDiff({
    transfers: transfersInPeriod.map((t) => ({
      fromCurrency: t.currencyOut,
      toCurrency: t.currencyIn,
      amountOut: Number(t.amountOut),
      amountIn: Number(t.amountIn),
      rate: t.rate == null ? null : Number(t.rate),
    })),
    rateNowPerUnit,
  });
  // 0 transfers ⇒ gFxDiffVnd = 0 (không có float lịch sử ⇒ 0 chênh · hợp lệ).
  // Có transfers mà ANY hop non-computable ⇒ null (K9a fallback: hSwallowsG=true).
  const gFxDiffVnd: number | null =
    transfersInPeriod.length === 0 ? 0 : fxDiff.gFxDiffVnd;

  // outflowVnd — nếu 0 topups ⇒ 0; nếu tất cả topups đều skip ⇒ null.
  const outflowVndFinal: number | null =
    topupsInPeriod.length === 0
      ? 0
      : outflowSkippedCount === topupsInPeriod.length
        ? null
        : outflowVnd;

  const reconciliation = computeReconciliation({
    outflowVnd: outflowVndFinal,
    aUsdtWalletVnd,
    bAgencyVnd,
    cVccProviderVnd,
    dGadsBalanceVnd,
    eTotalPayVnd,
    fFeeVnd,
    gFxDiffVnd,
  });

  // Currencies + danh sách custody kind gợi ý cho form nhập.
  const currencies = await prisma.currency.findMany({
    where: { active: true },
    select: { id: true, code: true, name: true, decimals: true },
    orderBy: [{ order: 'asc' }, { code: 'asc' }],
  });

  // K9b · TreasuryAccount + TreasuryTransfer cho 2 tab (nhịp 2 · D32).
  const treasuryAccountsRaw = await prisma.treasuryAccount.findMany({
    where: { ...(ws !== undefined ? { workspaceId: ws } : {}) },
    orderBy: [{ active: 'desc' }, { kind: 'asc' }, { name: 'asc' }],
  });
  const treasuryTransfersRaw = await prisma.treasuryTransfer.findMany({
    where: {
      ...(ws !== undefined ? { workspaceId: ws } : {}),
      date: {
        gte: new Date(`${from}T00:00:00Z`),
        lte: new Date(`${to}T23:59:59.999Z`),
      },
    },
    include: {
      fromAccount: { select: { id: true, kind: true, name: true } },
      toAccount: { select: { id: true, kind: true, name: true } },
    },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
  });

  const serialize = (rows: unknown) =>
    JSON.parse(JSON.stringify(rows, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));

  // Ngưỡng cảnh báo (h) chuyển từ USD sang VNĐ dùng CHÍNH rate giá vốn của
  // workspace tại toMonth (D30a · giá vốn thật — CẤM hằng số · FIX-1). Không
  // có rate ⇒ null ⇒ workspace skip so ngưỡng + nhãn "chưa đủ dữ liệu".
  const usdVndRateAtEnd = currencyRateMap.get('USD') ?? null;

  return (
    <ReconciliationWorkspace
      period={{ from, to }}
      toMonth={toMonth}
      canWriteCustody={canWriteCustody}
      currencies={currencies}
      // 8 số hạng đã tính · nhãn hệ + cảnh báo hiển thị ở UI
      reconciliation={reconciliation}
      usdVndRateAtEnd={usdVndRateAtEnd}
      warnings={{
        outflowSkippedCount,
        feeSkippedCount: feeAgg.skippedCount,
        adsUnclassifiedCidCount: adsCost.period.unclassifiedAccountIds.length,
        adsMissingRateRowCount: adsCost.period.missingRateRowCount,
        gadsBalanceMissingRateCount: dMissingRateCount,
        gadsBalanceUnclassifiedCount: dUnclassifiedCount,
        custodyMissingByKind: Object.fromEntries(
          Object.entries(byKind).map(([k, v]) => [k, v.missingCount]),
        ),
        currencyRatesMissing: [...currencyRateMap.entries()]
          .filter(([, r]) => r == null)
          .map(([code]) => code),
      }}
      // Nhóm ③ (D125c · V4 K9a) — đợt nạp trong kỳ + custody snapshots hiện tại
      topupsInPeriod={serialize(
        topupsInPeriod.map((t) => ({
          id: t.id,
          date: t.date,
          accountType: t.accountType,
          amount: t.amount.toString(),
          amountSource: t.amountSource?.toString() ?? null,
          currency: t.currency,
          rateVndPerUnit: t.rateVndPerUnit?.toString() ?? null,
          status: t.status,
          note: t.note,
        })),
      )}
      custodySnapshots={serialize(
        custodyRaw.map((s) => ({
          id: s.id,
          periodKey: s.periodKey,
          custodyKind: s.custodyKind,
          custodyName: s.custodyName,
          amount: s.amount.toString(),
          currencyId: s.currencyId,
          currencyCode: s.currency.code,
          note: s.note,
          enteredByUserId: s.enteredByUserId,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        })),
      )}
      writeWorkspaceId={writeWsId ?? null}
      treasuryAccounts={serialize(
        treasuryAccountsRaw.map((a) => ({
          id: a.id,
          kind: a.kind,
          name: a.name,
          active: a.active,
          note: a.note,
          createdAt: a.createdAt.toISOString(),
          updatedAt: a.updatedAt.toISOString(),
        })),
      )}
      treasuryTransfers={serialize(
        treasuryTransfersRaw.map((t) => ({
          id: t.id,
          date: t.date.toISOString(),
          fromAccount: t.fromAccount,
          toAccount: t.toAccount,
          amountOut: t.amountOut.toString(),
          currencyOut: t.currencyOut,
          amountIn: t.amountIn.toString(),
          currencyIn: t.currencyIn,
          fee: t.fee?.toString() ?? null,
          feeCurrency: t.feeCurrency,
          rate: t.rate?.toString() ?? null,
          note: t.note,
        })),
      )}
      gFxDiffPerHop={fxDiff.perHop}
    />
  );
}
