// IA/N1a (2026-08-12) — hằng số chia sẻ CROSS-RUNTIME (Node ESM `.mjs`
// scripts + TS `.ts` code). Xem `domain-normalize.mjs` pattern cùng repo:
// scripts KHÔNG bundle TS ⇒ canonical phải là JS + `.d.mts` sidecar cho TS.
//
// 🟥 CẤM chép sang script/file khác — thêm hằng số mới phải thêm ở đây.

/**
 * `notes` của hàng cha AffiliateOffer do backfill A2-1 (`scripts/build-offer-tree-from-topads.mjs`)
 * đẻ ra khi chưa có sheet Research để làm giàu metadata. Import sheet (V3)
 * DÙNG chuỗi này để phân biệt "hàng auto A2-1 chưa ai nhập tay" vs "hàng
 * người dùng đã sửa" — điều kiện UPDATE.
 *
 * 🟥 PHẢI khớp hệt chuỗi trong `scripts/build-offer-tree-from-topads.mjs:53`
 * (nếu đổi ở kia thì đổi ở đây; guard test canh chéo).
 */
export const PARENT_NOTE = 'auto A2-1 từ topAds — chờ sheet làm giàu';
