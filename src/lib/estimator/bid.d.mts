// TS type sidecar cho bid.mjs. Canonical logic ở .mjs (lý do: test Node ESM
// không bundle TS — xem header bid.mjs). KHÔNG tạo bid.ts cùng thư mục (BẪY 8e).

/** 6 số liệu chương trình người dùng gõ tay (đơn vị = currency đang chọn ở client). */
export type BidInputs = {
  /** Giá đơn trung bình (AOV). */
  aov: number;
  /** Tỉ lệ hoa hồng (%). */
  commPct: number;
  /** Tỉ lệ chuyển đổi (%). */
  convPct: number;
  /** Tỉ lệ hủy / hoàn (%). */
  cancelPct: number;
  /** CPC dự tính. */
  cpc: number;
  /** Ngân sách mỗi ngày. */
  budget: number;
};

/** Trục cấu hình ladder + lưới nhạy cảm (client truyền theo đơn vị hiện tại). */
export type BidAxes = {
  ladderCpcs?: number[];
  sensiConvs?: number[];
  sensiCpcs?: number[];
};

export type Verdict = 'LÃI LỚN' | 'LÃI' | 'GẦN HÒA' | 'LỖ';

/** Lời/lỗ tại một mức cpc. */
export type BidAtCpc = {
  costPerOrder: number;
  profitPerOrder: number;
  roas: number;
  verdict: Verdict;
  note: 'trong khoảng khuyến nghị' | 'còn lời' | 'vượt trần → lỗ';
};

/** Một dòng bậc thang giá thầu. */
export type BidLadderRow = {
  cpc: number;
  costPerOrder: number;
  profitPerOrder: number;
  roas: number;
  verdict: Verdict;
};

export type BidBudget = {
  clicksBought: number;
  ordersPerDay: number;
  profitPerDay: number;
  profitPerMonth: number;
  suggestedBudget: number;
};

export type BidResult = {
  netComm: number;
  clicksPerOrder: number;
  ceiling: number;
  recommended: number;
  at: BidAtCpc;
  ladder: BidLadderRow[];
  budget: BidBudget;
  /** Ma trận lời/lỗ trên 100 click: hàng = SENSI_CONVS, cột = sensiCpcs. */
  sensitivity: number[][];
};

export function verdictOf(roas: number): Verdict;
export function computeBid(inputs: BidInputs, axes?: BidAxes): BidResult;
export const LADDER_CPCS_USD: number[];
export const SENSI_CPCS_USD: number[];
export const SENSI_CONVS: number[];
