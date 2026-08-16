// K7a-v2 · FIX-1 · F1 — Hàm THUẦN + sổ dữ liệu 16 mục tab Database.
//
// Chuyển từ .ts sang .mjs + .d.mts (khuôn `role-rank.mjs`/`formulas.mjs`):
// tests ESM import HÀNG THẬT, không mirror inline (luật 8d).
//
// Công thức bất biến: 9 kind một-bậc + 1 (ACCOUNT_TYPE) + 2 × (số nhánh NICHE_MAJOR active).
// Thêm nhánh thứ tư qua CRUD Taxonomy ⇒ tự thành 18 mục, không sửa code (E12a · D99 vế 2).
//
// Luật 8e: file này ở `src/lib/taxonomy/`; CẤM đặt `database-items.ts` cùng thư mục.

/** 9 kind một-bậc — thứ tự cố định theo cột sheet Database (A→V). */
export const SINGLE_LEVEL_KINDS = Object.freeze([
  Object.freeze({ kind: 'STAGE',           label: 'Giai đoạn' }),
  Object.freeze({ kind: 'NICHE_MAJOR',     label: 'Ngách Lớn' }),
  Object.freeze({ kind: 'COMMISSION_TYPE', label: 'Loại hoa hồng' }),
  Object.freeze({ kind: 'PAY_TERM',        label: 'Thời gian Pay' }),
  Object.freeze({ kind: 'PPC_STATUS',      label: 'PPC Status' }),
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
]);

/** Đặc biệt: ACCOUNT_TYPE có sẵn từ K3a, nằm CHUNG tab Database (D101a). */
export const ACCOUNT_TYPE_ITEM = Object.freeze({
  kind: 'ACCOUNT_TYPE',
  label: 'Loại TK',
  warningNote: 'Đang được CampaignTopup dùng (K3a). Sửa/xoá có ảnh hưởng dòng nạp hiện có.',
});

/** Multi-branch kinds (2 bậc) — nhánh SINH TỪ DỮ LIỆU (E12a). */
export const BRANCHED_KINDS = Object.freeze([
  Object.freeze({ kind: 'NICHE_MINOR', label: 'Ngách Nhỏ' }),
  Object.freeze({ kind: 'CRITERIA',    label: 'Tiêu chí' }),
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
