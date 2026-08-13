// IA/N1a (2026-08-12) — hằng số chia sẻ giữa API offers, import script + guard test.
//
// 🟥 1 nguồn (feedback-second-copy-always-drifts). Bất kỳ file nào cần các
// constant này ĐỀU import từ đây, không chép/gõ lại giá trị.
//
// PARENT_NOTE canonical ở `parent-note.mjs` (scripts .mjs chạy Node thô không
// bundle TS). File .ts này re-export để consumer TS gọi 1 chỗ.
// Đặt tên file khác `.ts` để tránh Webpack module resolution ambiguity
// (constants.ts + constants.mjs cùng tên gây build fail).
export { PARENT_NOTE } from './parent-note.mjs';

/**
 * Trạng thái AffiliateOffer hiện được PATCH chấp nhận. IA/N4a (2026-08-14) thêm
 * 'BLACKLISTED' — offer bị dừng vĩnh viễn vì lý do nghiệp vụ (fraud domain,
 * chargeback, vi phạm chính sách affiliate…). Bulk-generator chặn không cho
 * tạo campaign trên domain thuộc offer BLACKLISTED (server-side, 409).
 *
 * Không dùng enum Postgres — schema.prisma khai `status String @default("ACTIVE")`
 * để giữ cửa cho backfill/legacy value. Validate ở tầng API.
 */
export const OFFER_STATUSES = ['ACTIVE', 'PAUSED', 'DISABLED', 'BLACKLISTED'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];
export function isOfferStatus(v: unknown): v is OfferStatus {
  return typeof v === 'string' && (OFFER_STATUSES as readonly string[]).includes(v);
}

// IA/N4a: chuyển status → 'BLACKLISTED' yêu cầu `reason` (ghi vào notes có
// timestamp, không cột mới — spec §6 V1). Un-blacklist (BLACKLISTED → khác)
// KHÔNG yêu cầu reason (rollback thao tác quản trị).
export const BLACKLIST_REASON_MIN_LEN = 3;
export const BLACKLIST_REASON_MAX_LEN = 200;

/**
 * Field TIỀN của AffiliateOffer bị mask cho MEMBER (RBAC-3 default per
 * PLAN-IA §6.2). Server-side mask — client KHÔNG được nhận số rồi tự null
 * (F12 pattern: che UI = rò qua Network tab, xem cockpit §0 luật 5).
 *
 * 🟥 Pattern G3 cockpit: thêm field TIỀN mới vào schema ⇒ CẤM quên bổ sung
 * vào danh sách này. Guard test §4(c) đọc source thật để canh.
 *
 * Không mask: `payoutTerms` (Net 30 — không phải số tiền), `defaultCurrency`,
 * `commission*` khác không có ở AffiliateOffer level (chỉ ở CommissionEntry).
 */
export const MEMBER_MASKED_OFFER_FIELDS = [
  'commissionPct',
  'minPay',
  'payoutAmount',
  'payoutPct',
] as const;
export type MemberMaskedOfferField = (typeof MEMBER_MASKED_OFFER_FIELDS)[number];
