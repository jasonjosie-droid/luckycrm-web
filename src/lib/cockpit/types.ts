// project-cockpit · Phase C bước 10 (2026-08-10) — payload types.
//
// 🟥 Payload là hợp đồng SERVER→CLIENT. Không thêm số suy diễn được doanh thu
// vào type STAFF; nếu STAFF null EPC nhưng payload còn Comm là rò cả bảng
// (bài học L-2c).
//
// 🟥 Mask ở SERVER trước khi trả — xem mask.ts. Client không được nhận số
// rồi tự null (F12: che UI là rò qua Network tab).

import type { TimeframeInput, TimeframeRange } from '../dashboard/timeframe';
import type { DashboardRole } from '../dashboard/types';

/** Vai trò rút gọn — K11 (D95): thang 3 bậc + SYSTEM (dashboard coerceRole hợp thức). */
export type CockpitRole = DashboardRole;

/** Chế độ xem — "project" tổng theo cha, "ref" đào sâu 1 ref của cha đó. */
export type CockpitViewMode = 'project' | 'ref';

/** Trục thời gian của các số tiền trong payload (F1 · 2026-08-11). */
export type CockpitMoneyAxis = 'cumulative' | 'period';

/** Scope của payload — client dùng để đối chiếu URL / breadcrumb. */
export type CockpitScope = {
  // IA/N0 (2026-08-12): rename định danh — giá trị là AffiliateOffer.id (cha),
  // không phải model Project (đã gỡ). Query param công khai `?p=` giữ nguyên
  // (deep-link đã chia sẻ). Cache prefix bumped `c2 → c3` cùng lượt.
  offerId: number | null;
  refId: number | null;
  viewMode: CockpitViewMode;
  timeframe: TimeframeInput;
  range: Omit<TimeframeRange, 'fromDate' | 'toDate'>;   // FIX-1: same
  role: CockpitRole;
  /**
   * L-2b · STAFF = false → mask tại server. Bật lên payload để client biết
   * VÌ SAO các field money của mình là null (không phải bug), không phải để
   * client có quyền mở khoá.
   */
  moneyVisible: boolean;
  /**
   * 🟥 F1 (2026-08-11) — trục thời gian của toàn bộ số tiền + 7 chỉ số suy
   * diễn (epc · marginPerClickAccrual · marginPerClickCash · roiAccrual ·
   * roiCash · accrualPLUsd · cashPLUsd).
   *
   * `'cumulative'` = luỹ kế TOÀN THỜI, KHÔNG đổi theo `timeframe`. Client
   * BẮT BUỘC hiện nhãn "luỹ kế toàn thời — không đổi theo khung ngày" cạnh
   * nhóm chỉ số đó (nếu không, người dùng đổi khung thấy số đứng im sẽ
   * tưởng UI hỏng).
   *
   * `'period'` = đo theo `range` — sẽ mở khi `AccountStatementPeriod.campaigns[]`
   * có dữ liệu (đo prod 11/08 = rỗng cả 3 kỳ). Xem
   * [[campaign-daily-metric-is-snapshot]] và §N6b của money-principles.
   */
  moneyAxis: CockpitMoneyAxis;
};

/**
 * Chỉ số tài chính đã rút gọn cho 1 hàng (project HOẶC ref).
 * Field bị mask STAFF = null (khác 0). 🟥 Consumer phải phân biệt.
 */
export type CockpitMoneyRow = {
  // Nhóm 1 · chi phí + hoạt động — MỌI vai trò xem được (DATA_CONTRACT §5)
  // D208 · HF-1 (23/08) · grain per-offer. Nhãn UI vẫn "Total Ads" (GLOSSARY §1 v2).
  netCostOfferUsd: number;
  totalPayUsd: number;
  netCostUsd: number;
  // D218 · HF-BONUS-SURFACE (23/08) · Total Bonus = netCost − Total Pay (nhóm 1,
  // không mask — không chứa Comm, chỉ từ chi phí + đã trả). Có thể ÂM khi prepaid
  // vượt tiêu (D217) — UI render '—' cho ca âm để phân biệt với 0 = "không có
  // khuyến mãi thật".
  // §K6-β3-b-2 · D226 (24/08) — permKey `totalBonus` gate tại embed site: null
  // khi caller không có quyền (phân biệt với âm=prepaid). UI kẹp cả hai: null →
  // '—' (không quyền), âm → '—' (prepaid dư). Xem OfferCockpitView.tsx render.
  totalBonusUsd: number | null;
  // 🟥 Vòng SỬA 2026-08-11 (Jason CHỐT lại): feesTotalUsd + adjustmentTotalUsd
  // là CẤU PHẦN CHI PHÍ (netCost = Ads + otherCost + adj + fees), cùng bản chất
  // netCostUsd. L-2c nói về DOANH THU và số SUY DIỄN ra doanh thu,
  // KHÔNG phải mọi field mang đơn vị tiền. Mask 2 field này = mask nửa vời (vì
  // STAFF thấy netCost + Ads ⇒ suy ra fees+adj) + làm UI khó hiểu. Không mask.
  feesTotalUsd: number;                 // VAT + DST + Reg + phí — cấu phần netCost
  adjustmentTotalUsd: number;           // điều chỉnh Google (rebate/promo) — cấu phần netCost
  clicks: number;
  impressions: number;
  ctr: number | null;                   // Clicks/Impressions × 100 · null khi Imp=0
  cpcAdsUsd: number | null;             // netCost / Clicks · null khi Clicks=0 (nhãn UI: "Total Ads")
  cpcPayUsd: number | null;             // Total Pay / Clicks · null khi Clicks=0

  // Nhóm 2 · doanh thu + suy diễn — MASK cho STAFF (null)
  commAccrualUsd: number | null;        // Σ CommissionEntry.grossUsd earnedMonth∈kỳ
  commCashUsd: number | null;           // + status='RECEIVED'
  epcUsd: number | null;                // Comm kỳ / Clicks — chứa Comm
  marginPerClickAccrualUsd: number | null;
  marginPerClickCashUsd: number | null;
  roiAccrual: number | null;
  roiCash: number | null;
  accrualPLUsd: number | null;
  cashPLUsd: number | null;
  unpaidUsd: number | null;             // Σ max(0, balanceAmount) — thuộc nhóm nợ
};

/** Hàng ref (con). Có thêm refCode + parent info. */
export type CockpitRefRow = CockpitMoneyRow & {
  refId: number;
  refCode: string | null;
  landingDomain: string | null;
  offerName: string;
  /** Số CID trực thuộc ref này (đã lọc INV-1 vi phạm ra ngoài). */
  cidCount: number;
  /**
   * 🟥 K-MONEY-GRAIN kỳ 4 M4 (2026-09-20 · D436 owner-prefix semantic + D437
   * short prefix) — Profile Code owner-join for AdsTab chip render. Resolved
   * server-side via GoogleAdsAccount → refLink → participation → profile →
   * owner chain (first account with a complete chain wins the label; all
   * accounts under a ref should share the same profile in practice). Both
   * fields null when no account under the ref carries a refLink linked to a
   * Profile — legacy pre-M2 data or a ref not yet bound to a participation.
   * Consumer: β cockpit + δ ads chips render `${profileCode} · ${ownerName}`.
   */
  profileCode: string | null;
  ownerName: string | null;
};

/** Hàng CID. Có sức khoẻ tài khoản (không mask). */
export type CockpitCidRow = CockpitMoneyRow & {
  cid: string;
  currency: string | null;
  computedStatus: string | null;
  status: string | null;
  /** Login email đã mask cho STAFF (D17 pattern) — server-side. */
  loginEmailMasked: string;
  /**
   * Có nằm ngoài tầng ref hay không (INV-1 vi phạm HOẶC không topAds).
   * true ⇒ băng đỏ trên UI (DATA_CONTRACT §1 · CẤM pro-rata).
   */
  unresolvedRef: boolean;
};

/** Cờ INV-1 kèm chi tiết — Phase D dựng băng đỏ theo `unresolvedCids/Usd`. */
export type CockpitInv1Flag = {
  violated: boolean;
  /**
   * CID có `Campaign.derivedRefCode` khác `refCode` của ref đã gán (JOIN
   * `affiliateOfferId`).
   *
   * 🟥 F2 (2026-08-11) TRUNG THỰC HOÁ — phép đo này RỖNG THEO CẤU TRÚC
   * trên dữ liệu hiện tại: (i) INNER JOIN đòi `affiliateOfferId NOT NULL`
   * mà backfill để CID vi phạm INV-1 ở NULL (`scripts/backfill-affiliate-offer-id.mjs`
   * :39-41); (ii) `Campaign.derivedRefCode` = 0/85 trên prod (đo 11/08 ·
   * theo thiết kế `CampaignService.List`). Field GIỮ để tương lai backfill
   * `derivedRefCode` sẽ bắt ngay không cần code mới.
   *
   * 🟥 Khối D KHÔNG được dựng băng đỏ "0 vi phạm" trên phép đo cấu trúc
   * không-thể-khác-0. Dùng `unresolvedCids`/`unresolvedUsd` (đo được).
   *
   * Nguồn thật INV-1 hiện tại: `scripts/backfill-affiliate-offer-id.mjs` →
   * `scripts/reports/inv1-violations-*.csv`, KHÔNG phải payload này.
   */
  violatingCids: string[];
  /** CID chưa gán affiliateOfferId (topAds có URL nhưng chưa map). */
  unresolvedCids: string[];
  /** Σ chi phí của tất cả CID chưa vào tầng ref (violating + unresolved). */
  unresolvedUsd: number;
};

/** Dữ liệu tổng theo hàng cha (project). Rỗng khi viewMode='ref'. */
export type CockpitProjectHeader = {
  // IA/N0 (2026-08-12): tương tự CockpitScope — giá trị là AffiliateOffer.id
  // (cha), model Project đã gỡ.
  offerId: number;
  offerName: string;
  landingDomain: string | null;
  projectCode: string | null;
  niche: string | null;
  stage: string | null;
  regStatus: string | null;
  refCount: number;
  cidCount: number;
} & CockpitMoneyRow;

export type CockpitPayload = {
  scope: CockpitScope;
  /** Header tổng — project khi viewMode='project', ref khi viewMode='ref'. */
  header: CockpitProjectHeader | CockpitRefRow;
  /** Danh sách ref của project (chỉ có khi viewMode='project'). */
  refs?: CockpitRefRow[];
  /** Danh sách CID trực thuộc header (project → mọi ref; ref → riêng ref đó). */
  cids: CockpitCidRow[];
  /** INV-1 guard. Băng đỏ Phase D dùng field này. */
  inv1: CockpitInv1Flag;
};
