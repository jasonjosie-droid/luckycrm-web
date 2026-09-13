// K7a-v2 · FIX-1 · F1 — Hàm THUẦN + sổ dữ liệu tab Database.
// K7b · V5 (2026-08-17 · D108b) — thêm TRAFFIC_TIER + MIN_PAY_TIER · SINGLE_LEVEL_KINDS 9→11.
//
// Chuyển từ .ts sang .mjs + .d.mts (khuôn `role-rank.mjs`/`formulas.mjs`):
// tests ESM import HÀNG THẬT, không mirror inline (luật 8d).
//
// Công thức bất biến: N kind một-bậc + 1 (ACCOUNT_TYPE) + M × (số nhánh NICHE_MAJOR active).
//   K7a-v2 (2026-08-16): N = 9  → 9+1+2×3 = 16
//   K7b    (2026-08-17): N = 11 → 11+1+2×3 = 18 (thêm 2 tier từ D108b)
//   K-AFFPROFILE-MODEL M2 (2026-09-13 · Master 2 · D434/D438):
//     PPC_STATUS removed from SINGLE_LEVEL_KINDS · CRITERIA removed from BRANCHED_KINDS.
//     N = 10 · M = 1 → 10+1+1×3 = 14 (assuming 3 active NICHE_MAJOR branches).
// Thêm nhánh thứ tư qua CRUD Taxonomy ⇒ tự thành 15 mục, không sửa code (E12a · D99 vế 2).
//
// Luật 8e: file này ở `src/lib/taxonomy/`; CẤM đặt `database-items.ts` cùng thư mục.

/** 10 kind một-bậc — thứ tự cố định theo cột sheet Database (A→V) + 2 tier K7b (F·I).
 * K-AFFPROFILE-MODEL M2 (2026-09-13 · D434/D438): PPC_STATUS removed. */
export const SINGLE_LEVEL_KINDS = Object.freeze([
  Object.freeze({ kind: 'STAGE',           label: 'Giai đoạn' }),
  Object.freeze({ kind: 'NICHE_MAJOR',     label: 'Ngách Lớn' }),
  Object.freeze({ kind: 'COMMISSION_TYPE', label: 'Loại hoa hồng' }),
  Object.freeze({ kind: 'PAY_TERM',        label: 'Thời gian Pay' }),
  Object.freeze({ kind: 'NETWORK',         label: 'Network' }),
  Object.freeze({
    kind: 'WALLET_TYPE',
    label: 'Loại Ví',
    warningNote: 'Nhãn trên hồ sơ offer — KHÁC nơi giữ tiền (K9b)',
  }),
  Object.freeze({
    kind: 'TOPUP_KIND',
    label: 'Loại nạp Ads',
    warningNote: 'Chỉ là nhãn phân loại dòng nạp. CẤM dùng làm nguồn Total Bonus (D31: Bonus = SUY RA)',
  }),
  Object.freeze({ kind: 'FUND_STATUS',     label: 'Trạng Thái Funds' }),
  // K7b · V5 (D108b): thang bậc cho offer form — giá trị lưu VẪN LÀ SỐ THẬT trên
  // AffiliateOffer.trafficMonthly/minPay; thang chỉ để bấm nhanh (D56 nguyên vẹn).
  Object.freeze({
    kind: 'TRAFFIC_TIER',
    label: 'Traffic (bậc)',
    warningNote: 'Thang bậc để bấm nhanh — offer vẫn lưu SỐ THẬT ở trafficMonthly (D56)',
  }),
  Object.freeze({
    kind: 'MIN_PAY_TIER',
    label: 'Min Pay (bậc)',
    warningNote: 'Thang bậc để bấm nhanh — offer vẫn lưu SỐ THẬT ở minPay (D56). Mục "Other" ⇒ không điền',
  }),
]);

/** Đặc biệt: ACCOUNT_TYPE có sẵn từ K3a, nằm CHUNG tab Database (D101a). */
export const ACCOUNT_TYPE_ITEM = Object.freeze({
  kind: 'ACCOUNT_TYPE',
  label: 'Loại TK',
  warningNote: 'Đang được CampaignTopup dùng (K3a). Sửa/xoá có ảnh hưởng dòng nạp hiện có.',
});

/** Multi-branch kinds (2 bậc) — nhánh SINH TỪ DỮ LIỆU (E12a).
 * K-AFFPROFILE-MODEL M2 (2026-09-13 · D434/D438): CRITERIA removed
 * (AffiliateOfferCriterion table dropped · Taxonomy CRITERIA rows deleted). */
export const BRANCHED_KINDS = Object.freeze([
  Object.freeze({ kind: 'NICHE_MINOR', label: 'Ngách Nhỏ' }),
]);

/**
 * Sinh danh sách mục tab Database từ danh sách NICHE_MAJOR active.
 * KHÔNG đọc DB — chỉ dựng từ input để có thể test và tái dùng cả server/client.
 */
export function buildDatabaseItems(activeNicheMajors) {
  const items = [];
  for (const s of SINGLE_LEVEL_KINDS) {
    items.push({ id: s.kind, kind: s.kind, parentValue: null, label: s.label, warningNote: s.warningNote });
  }
  for (const b of BRANCHED_KINDS) {
    for (const branch of activeNicheMajors) {
      items.push({
        id: `${b.kind}::${branch}`,
        kind: b.kind,
        parentValue: branch,
        label: `${b.label} · ${branch}`,
      });
    }
  }
  items.push({
    id: ACCOUNT_TYPE_ITEM.kind,
    kind: ACCOUNT_TYPE_ITEM.kind,
    parentValue: null,
    label: ACCOUNT_TYPE_ITEM.label,
    warningNote: ACCOUNT_TYPE_ITEM.warningNote,
  });
  return items;
}
