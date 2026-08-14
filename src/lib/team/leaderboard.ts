// IA v2 · N3 (2026-08-14) — Leaderboard 3 trục cho /employees/leaderboard.
//
// [HARD] BA TRỤC KHÁC HỆ — CẤM cộng thành một điểm tổng (BILLING_CANON §5):
//   · Commission : CommissionEntry JOIN AffiliateOffer.assignedEmployeeId.
//                  Trục = earnedMonth (kỳ phát sinh, N2 accrual).
//                  Cash = RECEIVED · Accrual = PENDING+APPROVED+RECEIVED (N4).
//                  Helper USD IMPORT từ analytics/commission-usd — CẤM chép
//                  thân hàm (luật [[second-copy-always-drifts]]).
//   · Total Pay/Ads : aggregate GoogleAdsAccount theo assignedEmployeeId.
//                  Trục = luỹ kế snapshot (GoogleAdsAccount là ảnh chụp
//                  kỳ mới nhất — CANON §6).
//                  totalAds = Σ(spendTotalUsd + otherCostUsd)   (CANON §4).
//                  totalPay = Σ paymentsTotalUsd                (CANON §4).
//   · Threshold (D6) : 3 candidate PLAN §6.1 — hiện render CẢ 3 song song,
//                  default sort = (ii) "totalAds − totalPay" (D6 tạm chốt
//                  12/08 · DEMO_NOTES §5). CẤM tự tính "nợ" bằng
//                  netCost−totalPay (BILLING_CANON §7 bẫy B14 + §4b).
//                  (iii) "Nợ chưa trả" = Σ max(0, balanceAmountUsd) THEO
//                  TỪNG CID — cộng nợ per-row rồi mới tổng.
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
// (fromYm/toYm YYYY-MM inclusive). Pay/Ads/Threshold không có tham số vì
// nguồn là snapshot luỹ kế theo cột USD frozen tại sync (§6 CANON).

import { prisma } from '@/lib/db';
import { num, type Numeric } from '@/lib/format';
import {
  commissionRowUsdReceived,
  commissionRowUsdPending,
} from '@/lib/analytics/commission-usd';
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
  // Trục A · Commission (theo kỳ earnedMonth)
  commReceivedUsd: number; // N4 Cash — RECEIVED only
  commAccrualUsd: number;  // N4 Accrual — PENDING+APPROVED+RECEIVED
  // Trục B · Pay/Ads (luỹ kế snapshot)
  totalPayUsd: number;
  totalAdsUsd: number;
  // Trục C · Threshold (D6 · 3 candidate song song)
  thresholdCreditUsd: number;    // (i) Σ paymentThresholdAmountUsd (fallback currentThresholdAmount)
  thresholdAdvantageUsd: number; // (ii) totalAds − totalPay — DEFAULT SORT
  unpaidUsd: number;             // (iii) Σ max(0, balanceAmountUsd) PER CID
  // Người tìm (created)
  foundCount: number;
  // Số CID người này đang quản (tham chiếu để đối chiếu tay)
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
export async function fetchLeaderboard(
  wsId: number | undefined,
  period: LeaderboardPeriod,
): Promise<LeaderboardResult> {
  const wsWhere = wsId === undefined ? {} : { workspaceId: wsId };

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
      offer: { select: { assignedEmployeeId: true } },
    },
  });
  const commFiltered = filterByEarnedMonth(commRows, period.fromYm, period.toYm);

  const commReceivedByEmp = new Map<number, number>();
  const commAccrualByEmp = new Map<number, number>();
  for (const r of commFiltered) {
    const empId = r.offer?.assignedEmployeeId;
    if (empId == null) continue;
    commReceivedByEmp.set(empId, (commReceivedByEmp.get(empId) ?? 0) + commissionRowUsdReceived(r));
    commAccrualByEmp.set(empId, (commAccrualByEmp.get(empId) ?? 0) + commissionRowUsdPending(r));
  }

  // ── Trục B · Pay/Ads snapshot + Trục C candidate (i)(iii) ─────────────
  // GoogleAdsAccount là ảnh chụp kỳ mới nhất (CANON §6). Cộng theo
  // assignedEmployeeId. `unpaidUsd` = Σ max(0, balanceAmountUsd) THEO TỪNG
  // CID (§4b bằng chứng 2 — CẤM lấy max(0, Σnet − Σpay) ở cấp danh mục).
  const accounts = await prisma.googleAdsAccount.findMany({
    where: {
      ...wsWhere,
      assignedEmployeeId: employeeIds.length > 0 ? { in: employeeIds } : { in: [-1] },
    },
    select: {
      assignedEmployeeId: true,
      spendTotalUsd: true,
      otherCostUsd: true,
      paymentsTotalUsd: true,
      balanceAmountUsd: true,
      paymentThresholdAmountUsd: true,
      currentThresholdAmount: true,
    },
  });

  type AccBucket = {
    totalPayUsd: number;
    totalAdsUsd: number;
    unpaidUsd: number;
    thresholdCreditUsd: number;
    cidCount: number;
  };
  const accBy = new Map<number, AccBucket>();
  for (const a of accounts) {
    const empId = a.assignedEmployeeId;
    if (empId == null) continue;
    let b = accBy.get(empId);
    if (!b) {
      b = { totalPayUsd: 0, totalAdsUsd: 0, unpaidUsd: 0, thresholdCreditUsd: 0, cidCount: 0 };
      accBy.set(empId, b);
    }
    b.totalAdsUsd += num(a.spendTotalUsd as Numeric) + num(a.otherCostUsd as Numeric);
    b.totalPayUsd += num(a.paymentsTotalUsd as Numeric);
    const bal = a.balanceAmountUsd == null ? null : num(a.balanceAmountUsd as Numeric);
    if (bal != null) b.unpaidUsd += Math.max(0, bal);
    // (i) Ngưỡng Google cấp — fallback currentThresholdAmount khi USD chưa frozen.
    const cred = a.paymentThresholdAmountUsd != null
      ? num(a.paymentThresholdAmountUsd as Numeric)
      : num(a.currentThresholdAmount as Numeric);
    b.thresholdCreditUsd += cred;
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
    const totalPayUsd = acc?.totalPayUsd ?? 0;
    const totalAdsUsd = acc?.totalAdsUsd ?? 0;
    const uid = userIdByEmpId.get(e.id);
    return {
      employeeId: e.id,
      name: e.name,
      role: e.role,
      status: e.status,
      commReceivedUsd: commReceivedByEmp.get(e.id) ?? 0,
      commAccrualUsd: commAccrualByEmp.get(e.id) ?? 0,
      totalPayUsd,
      totalAdsUsd,
      thresholdCreditUsd: acc?.thresholdCreditUsd ?? 0,
      thresholdAdvantageUsd: totalAdsUsd - totalPayUsd,
      unpaidUsd: acc?.unpaidUsd ?? 0,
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
