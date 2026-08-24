// IA v2 · N3 (2026-08-14) → K8b · D34 (2026-08-15) — Leaderboard 2 TRỤC.
//
// [HARD] HAI TRỤC KHÁC HỆ — CẤM cộng thành một điểm tổng (BILLING_CANON §5):
//   · Commissions : CommissionEntry JOIN AffiliateOffer.assignedEmployeeId.
//                   Trục = earnedMonth (kỳ phát sinh, N2 accrual).
//                   Cash = RECEIVED · Accrual = PENDING+APPROVED+RECEIVED (N4).
//                   Helper USD IMPORT từ analytics/commission-usd — CẤM chép
//                   thân hàm (luật [[second-copy-always-drifts]]).
//                   MẶC ĐỊNH SORT = commReceivedUsd (N4: "chia tiền chỉ
//                   dùng cột đã nhận").
//   · Total Bonus : Total Ads − Total Pay = **KHUYẾN MÃI Google đã xác nhận**
//                   (D31 · D31b · K8a · L19 · L21). Nguồn 2 vế cùng hệ:
//                   Total Ads = Σ GoogleAdsAccount.netCostUsd (D31 · lõi K8a).
//                   Total Pay = Σ GoogleAdsAccount.paymentsTotalUsd.
//                   🟥 KHÔNG phải nợ, KHÔNG cộng vào doanh thu/P&L (double
//                   count — lãi đã trừ Total Pay nên khuyến mãi đã phản ánh).
//
// K8b · D34 · BỎ trục "hạn mức Google cấp" (thresholdCreditUsd) và cột
// unpaidUsd (Σ max(0, balanceAmount) — sau D31 CÙNG SỐ với Total Bonus).
// Trục Pay/Ads cũ bỏ khỏi bảng — quá tải cột cho vai Leader; K6 (PC v2) sẽ
// tick lại nếu Founder cần visibility per-employee.
//
// [HARD · R7] Offer BLACKLISTED KHÔNG bị lọc — comm/pay/ads đã phát sinh
// là có thật; blacklist là trạng thái HIỆN TẠI (N4a) chứ không xoá lịch sử.
//
// [HARD · R6] Employee.userId NULLABLE — nhân viên HR-only không có login.
// foundCount CHỈ đếm khi userId != null; nếu để `where createdById = null`
// sẽ thành "đếm mọi offer chưa rõ người tạo" (bug lộ). Build map từ
// employee → userId có filter Not-null trước khi query offer.
//
// Trục thời gian cho comm được caller quyết định qua tham số `period`
// (fromYm/toYm YYYY-MM inclusive). Total Bonus không có tham số vì nguồn
// là snapshot luỹ kế theo cột USD frozen tại sync (§6 CANON).

import { prisma } from '@/lib/db';
import { num, type Numeric } from '@/lib/format';
import type { Session } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions/server';
import {
  commissionRowUsdReceivedWithCtx,
  commissionRowUsdPendingWithCtx,
} from '@/lib/analytics/commission-usd';
// D218 · HF-BONUS-SURFACE · RULE-3 · MỘT NGUỒN cho công thức Total Bonus.
// Cockpit path dùng `totalBonus(m: MoneyInputs)`; leaderboard đã aggregate ở
// tầng Prisma chỉ có (netCostUsd, totalPayUsd) numeric ⇒ import helper số học
// `bonusFromAmounts`. Cùng file, cùng thân, hai cửa cho hai shape — không đẻ
// bản-thứ-hai (feedback_second_copy_always_drifts).
import { bonusFromAmounts } from '@/lib/cockpit/formulas.mjs';
import { getCommissionUsdContext } from '@/lib/analytics/commission-usd-context';
import { filterByEarnedMonth, widenEntryDateRange } from '@/lib/analytics/earned-month';

export type LeaderboardPeriod = {
  fromYm: string; // "YYYY-MM" inclusive
  toYm: string;   // "YYYY-MM" inclusive
};

export type LeaderboardRow = {
  employeeId: number;
  name: string;
  role: string;
  status: string;
  // Trục A · Commissions (theo kỳ earnedMonth) — MẶC ĐỊNH SORT = Received (N4).
  commReceivedUsd: number; // N4 Cash — RECEIVED only
  commAccrualUsd: number;  // N4 Accrual — PENDING+APPROVED+RECEIVED
  // Trục B · Total Bonus = Total Ads − Total Pay (D31 · D31b — Google KHUYẾN MÃI).
  // 2 vế cùng hệ luỹ kế snapshot: netCostUsd − paymentsTotalUsd (K8a lõi).
  // §K6-β3-b-2 · D226 — null khi caller không có permKey `totalBonus` (gate
  // tại embed site · fetchLeaderboard entry point). UI (LeaderboardTable.tsx)
  // kẹp `? fmtUsd : '—'` cùng khuôn HF-BONUS-SURFACE.
  totalBonusUsd: number | null;
  // Tham chiếu (không phải trục đo)
  foundCount: number;
  assignedCidCount: number;
};

export type LeaderboardResult = {
  rows: LeaderboardRow[];
  period: LeaderboardPeriod;
  // Data health · số nhân viên đang trong workspace + tổng offer đã gán.
  // Cho phép UI hiện chip "1 offer gán / 5 nhân viên" khi tập mỏng.
  employeeCount: number;
  assignedOfferCount: number;
};

// Chuẩn hoá "YYYY-MM" cho fallback default = 12 tháng gần nhất tính đến hôm nay UTC.
export function defaultLeaderboardPeriod(now: Date = new Date()): LeaderboardPeriod {
  const toY = now.getUTCFullYear();
  const toM = now.getUTCMonth() + 1;
  const fromDate = new Date(Date.UTC(toY, toM - 12, 1));
  const fromY = fromDate.getUTCFullYear();
  const fromM = fromDate.getUTCMonth() + 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  return { fromYm: `${fromY}-${pad(fromM)}`, toYm: `${toY}-${pad(toM)}` };
}

// Fetch leaderboard cho MỘT workspace (undefined = SYSTEM cross-workspace bypass).
// `wsId` = kết quả của `scopeWorkspaceId(session)` — caller đã áp RBAC ở trên.
// §K6-β3-b-2 · D226 · nhận `session` để gate `totalBonusUsd` tại entry point
// (D170/D171 · CỬA 1 wsId TỪ PHIÊN — không nhận wsId riêng cho hasPermission).
export async function fetchLeaderboard(
  session: Session,
  wsId: number | undefined,
  period: LeaderboardPeriod,
): Promise<LeaderboardResult> {
  const wsWhere = wsId === undefined ? {} : { workspaceId: wsId };
  // §K6-β3-b-2 · D226 · gate ở entry point (KHÔNG ở LeaderboardTable — component
  // thuần). null khi không quyền · number khi có (kể cả 0 hay âm — dù ca âm
  // không xảy ra ở đây vì aggregate ≥0 trong phần lớn ca; UI kẹp `?? '—'`).
  const totalBonusVisible = await hasPermission(session, 'totalBonus');

  const employees = await prisma.employee.findMany({
    where: wsWhere,
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, role: true, status: true, userId: true },
  });

  const employeeIds = employees.map((e) => e.id);
  const userIdByEmpId = new Map<number, number>();
  for (const e of employees) {
    if (e.userId != null) userIdByEmpId.set(e.id, e.userId);
  }
  const userIds = Array.from(new Set(userIdByEmpId.values()));

  // ── Trục A · Commission ────────────────────────────────────────────────
  // JOIN offer.assignedEmployeeId. Kỳ = earnedMonth: widen entryDate WHERE
  // ±45d rồi post-filter theo earnedMonthOf (cùng luật fetch-data.ts:258).
  const fromYmd = `${period.fromYm}-01`;
  const toYmd = ymEndDate(period.toYm);
  const wide = widenEntryDateRange(fromYmd, toYmd);
  const commRows = await prisma.commissionEntry.findMany({
    where: {
      ...wsWhere,
      entryDate: { gte: wide.from, lte: wide.to },
      offer: employeeIds.length > 0
        ? { assignedEmployeeId: { in: employeeIds } }
        : { assignedEmployeeId: { in: [-1] } },
    },
    select: {
      entryDate: true,
      earnedMonth: true,
      status: true,
      grossAmount: true,
      currency: true,
      // K3b V5 · 3 field mới cho ctx-path.
      currencyId: true,
      saleRateVnd: true,
      soldAt: true,
      offer: { select: { assignedEmployeeId: true } },
    },
  });
  const commFiltered = filterByEarnedMonth(commRows, period.fromYm, period.toYm);

  // K3b V5 · Xây saleRateMap 1 lần — cùng scope wsWhere với findMany bên trên.
  const usdCtx = await getCommissionUsdContext(wsWhere);

  const commReceivedByEmp = new Map<number, number>();
  const commAccrualByEmp = new Map<number, number>();
  for (const r of commFiltered) {
    const empId = r.offer?.assignedEmployeeId;
    if (empId == null) continue;
    commReceivedByEmp.set(empId, (commReceivedByEmp.get(empId) ?? 0) + commissionRowUsdReceivedWithCtx(r, usdCtx));
    commAccrualByEmp.set(empId, (commAccrualByEmp.get(empId) ?? 0) + commissionRowUsdPendingWithCtx(r, usdCtx));
  }

  // ── Trục B · Total Bonus (D31 · D34 · K8b) ────────────────────────────
  // GoogleAdsAccount là ảnh chụp kỳ mới nhất (CANON §6). Cộng theo
  // assignedEmployeeId. Total Bonus = Σ netCostUsd − Σ paymentsTotalUsd
  // (2 vế cùng hệ luỹ kế · K8a D31). K8b bỏ balanceAmountUsd/threshold*
  // — sau D31, cột legacy-debt (Σ max(0, balanceAmount)) và Advantage
  // (netCost − pay) CÙNG SỐ ⇒ giữ 1 cột duy nhất, gọi tên đúng bản chất.
  const accounts = await prisma.googleAdsAccount.findMany({
    where: {
      ...wsWhere,
      assignedEmployeeId: employeeIds.length > 0 ? { in: employeeIds } : { in: [-1] },
    },
    select: {
      assignedEmployeeId: true,
      netCostUsd: true,
      paymentsTotalUsd: true,
    },
  });

  type AccBucket = {
    netCostUsd: number;
    totalPayUsd: number;
    cidCount: number;
  };
  const accBy = new Map<number, AccBucket>();
  for (const a of accounts) {
    const empId = a.assignedEmployeeId;
    if (empId == null) continue;
    let b = accBy.get(empId);
    if (!b) {
      b = { netCostUsd: 0, totalPayUsd: 0, cidCount: 0 };
      accBy.set(empId, b);
    }
    b.netCostUsd += num(a.netCostUsd as Numeric);
    b.totalPayUsd += num(a.paymentsTotalUsd as Numeric);
    b.cidCount += 1;
  }

  // ── Người tìm (foundCount) ─────────────────────────────────────────────
  // COUNT(AffiliateOffer WHERE createdById IN userIds), rồi map ngược về
  // employeeId qua userIdByEmpId. Employee userId=null tự nhiên ra 0.
  const foundGroups = userIds.length > 0
    ? await prisma.affiliateOffer.groupBy({
        by: ['createdById'],
        where: { ...wsWhere, createdById: { in: userIds } },
        _count: { _all: true },
      })
    : [];
  const foundByUserId = new Map<number, number>();
  for (const g of foundGroups) {
    if (g.createdById != null) foundByUserId.set(g.createdById, g._count._all);
  }

  const rows: LeaderboardRow[] = employees.map((e) => {
    const acc = accBy.get(e.id);
    const netCostUsd = acc?.netCostUsd ?? 0;
    const totalPayUsd = acc?.totalPayUsd ?? 0;
    const uid = userIdByEmpId.get(e.id);
    return {
      employeeId: e.id,
      name: e.name,
      role: e.role,
      status: e.status,
      commReceivedUsd: commReceivedByEmp.get(e.id) ?? 0,
      commAccrualUsd: commAccrualByEmp.get(e.id) ?? 0,
      // D31 · D34 · D218 · Total Bonus = netCost − Total Pay (khuyến mãi Google).
      // MỘT NGUỒN thân hàm từ cockpit/formulas.mjs (bonusFromAmounts) — RULE-3.
      // §K6-β3-b-2 · D226 — gate tại entry point: null khi caller không có
      // permKey `totalBonus`.
      totalBonusUsd: totalBonusVisible ? bonusFromAmounts(netCostUsd, totalPayUsd) : null,
      foundCount: uid != null ? (foundByUserId.get(uid) ?? 0) : 0,
      assignedCidCount: acc?.cidCount ?? 0,
    };
  });

  const assignedOfferCount = await prisma.affiliateOffer.count({
    where: { ...wsWhere, assignedEmployeeId: { not: null } },
  });

  return {
    rows,
    period,
    employeeCount: employees.length,
    assignedOfferCount,
  };
}

// "YYYY-MM" → "YYYY-MM-DD" của ngày cuối tháng (UTC). Cho `widenEntryDateRange`.
function ymEndDate(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return `${ym}-28`;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return `${ym}-${String(last).padStart(2, '0')}`;
}
